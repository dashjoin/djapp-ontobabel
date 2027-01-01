-- suggests one link per class, to the best class of another publisher that is a better hub than itself. So groups get a hub and need few links
WITH c AS MATERIALIZED (
  SELECT k.id, k.source, s.publisher, string_to_array(k.key, ' ') AS w,
    words(substring(left(k.description, 200) from '(?:a\.k\.a\.|\maka\M|also called|also known as)\W+(?:an? |the )?(\w+)(?![\w-])')) AS alias
  FROM class k JOIN source s ON s.id = k.source
  -- technical classes that every API has
  WHERE k.deprecated IS NOT TRUE AND k.key NOT IN ('', 'error', 'link', 'link description', 'patch', 'metadata', 'thing', 'class')
), own AS MATERIALIZED (
  SELECT DISTINCT p.class, p.key FROM property p JOIN c ON c.id = p.class
  -- property names that say nothing about the class
  WHERE p.name NOT LIKE '%.%' AND p.key NOT IN ('id', 'object', 'link', 'metadata', 'livemode', 'type', 'description', 'name', 'url', 'image', 'deleted', 'sameas', 'status')
), learned AS MATERIALIZED (
  -- different names that a person has linked mean the same elsewhere, too
  SELECT a.key AS a, b.key AS b FROM property_link l JOIN property a ON a.id = l.property1 JOIN property b ON b.id = l.property2 WHERE l.status = 'approved' AND a.key <> b.key
  UNION SELECT b.key, a.key FROM property_link l JOIN property a ON a.id = l.property1 JOIN property b ON b.id = l.property2 WHERE l.status = 'approved' AND a.key <> b.key
), word AS MATERIALIZED (SELECT DISTINCT c.id, x FROM c, unnest(c.w) x
), near AS MATERIALIZED (
  -- equal names, or one name inside the other (address, postal address)
  SELECT DISTINCT a.id AS a, b.id AS b, CASE WHEN a.w = b.w THEN 'same' ELSE 'part' END AS how
  FROM c a JOIN word x ON x.id = a.id JOIN word y ON y.x = x.x JOIN c b ON b.id = y.id
  WHERE a.publisher <> b.publisher AND a.w <@ b.w
  -- or the description gives the other name: "a.k.a. storey"
  UNION ALL SELECT a.id, b.id, 'alias' FROM c a JOIN c b ON b.publisher <> a.publisher AND b.w = a.alias AND NOT b.w <@ a.w
), pair AS MATERIALIZED (
  SELECT n.a, n.b, n.how, count(DISTINCT x.key) AS shared, string_agg(DISTINCT x.key, ', ') AS names
  FROM near n LEFT JOIN (own x JOIN (SELECT a, b FROM learned UNION SELECT DISTINCT key, key FROM own) k ON k.a = x.key JOIN own y ON y.key = k.b) ON x.class = n.a AND y.class = n.b GROUP BY 1, 2, 3
), fit AS MATERIALIZED (
  SELECT p.*, (CASE how WHEN 'same' THEN 60 WHEN 'alias' THEN 55 ELSE 30 END + 10 * least(shared, 4))::int AS score
  FROM pair p
  -- without an equal name, the properties have to fit: at least two, and a third of the smaller class
  WHERE how <> 'part' OR (shared >= 2 AND shared * 3 >= (SELECT min(n) FROM (SELECT count(*) AS n FROM own WHERE class IN (p.a, p.b) GROUP BY class) z))
), open AS MATERIALIZED (
  SELECT x.* FROM (SELECT a, b, how, shared, names, score FROM fit UNION SELECT b, a, how, shared, names, score FROM fit) x
  WHERE NOT EXISTS (SELECT 1 FROM class_link l WHERE l.status = 'rejected' AND l.class1 = least(x.a, x.b) AND l.class2 = greatest(x.a, x.b))
), hub AS MATERIALIZED (
  -- how good a hub a class is: how many other sources it fits, then how many its source reaches
  SELECT o.a AS id, 1000 * count(DISTINCT cb.source) + 10 * max(r.n) + least(9, max(o.shared)) AS n
  FROM open o JOIN c ca ON ca.id = o.a JOIN c cb ON cb.id = o.b
  JOIN (SELECT ca.source, count(DISTINCT cb.source) AS n FROM open JOIN c ca ON ca.id = a JOIN c cb ON cb.id = b GROUP BY 1) r ON r.source = ca.source GROUP BY 1
), best AS (
  SELECT DISTINCT ON (o.a) o.* FROM open o JOIN hub x ON x.id = o.a JOIN hub y ON y.id = o.b
  WHERE (y.n, o.b) > (x.n, o.a) ORDER BY o.a, o.score + y.n / 100 DESC, y.n DESC, o.b DESC
), grp AS MATERIALIZED (SELECT * FROM class_groups('{approved}'))
INSERT INTO class_link(id, class1, class2, status, score, reason)
SELECT least(a, b) || ' = ' || greatest(a, b), least(a, b), greatest(a, b), 'suggested', score,
  CASE how WHEN 'same' THEN 'same name' WHEN 'alias' THEN 'the description gives the other name' ELSE 'similar name' END
  || CASE WHEN shared > 0 THEN ', shared properties: ' || names ELSE ', no shared properties' END
FROM best LEFT JOIN grp x ON x.id = a LEFT JOIN grp y ON y.id = b
WHERE x.hub IS NULL OR y.hub IS NULL OR x.hub <> y.hub
ON CONFLICT DO NOTHING
