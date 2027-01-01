-- suggests one link per class, to the best class of another publisher that is a better hub than itself. So groups get a hub and need few links
WITH c AS MATERIALIZED (
  SELECT k.id, k.source, s.publisher, string_to_array(k.key, ' ') AS w,
    words(substring(left(k.description, 200) from '(?:a\.k\.a\.|\maka\M|also called|also known as)\W+(?:an? |the )?(\w+)(?![\w-])')) AS alias
  FROM class k JOIN source s ON s.id = k.source
  -- technical classes that every API has
  WHERE k.deprecated IS NOT TRUE AND k.key NOT IN ('', 'error', 'link', 'link description', 'patch', 'metadata', 'thing', 'class')
  -- lists of another class, such as Invoices of Invoice
  AND NOT EXISTS (SELECT 1 FROM class o WHERE o.source = k.source AND o.key = k.key AND lower(k.name) = lower(o.name) || 's')
), own AS MATERIALIZED (
  SELECT DISTINCT p.class, p.key FROM property p JOIN c ON c.id = p.class
  -- property names that say nothing about the class
  WHERE p.name NOT LIKE '%.%' AND p.key NOT IN ('id', 'object', 'link', 'metadata', 'livemode', 'type', 'resourcetype', 'description', 'name', 'url', 'image', 'deleted', 'sameas', 'status')
), learned AS MATERIALIZED (
  -- different names that a person has linked mean the same elsewhere, too
  SELECT a.key AS a, b.key AS b FROM property_link l JOIN property a ON a.id = l.property1 JOIN property b ON b.id = l.property2 WHERE l.status IN ('approved', 'declared') AND a.key <> b.key
  UNION SELECT b.key, a.key FROM property_link l JOIN property a ON a.id = l.property1 JOIN property b ON b.id = l.property2 WHERE l.status IN ('approved', 'declared') AND a.key <> b.key
), word AS MATERIALIZED (SELECT DISTINCT c.id, x FROM c, unnest(c.w) x
), near AS MATERIALIZED (
  -- equal names, or one name inside the other (address, postal address)
  SELECT DISTINCT a.id AS a, b.id AS b, CASE WHEN a.w = b.w THEN 'same' ELSE 'part' END AS how
  FROM c a JOIN word x ON x.id = a.id JOIN word y ON y.x = x.x JOIN c b ON b.id = y.id
  WHERE a.publisher <> b.publisher AND a.w <@ b.w
  -- or the description gives the other name: "a.k.a. storey"
  UNION ALL SELECT a.id, b.id, 'alias' FROM c a JOIN c b ON b.publisher <> a.publisher AND b.w = a.alias AND NOT b.w <@ a.w
), keys AS MATERIALIZED (SELECT class, array_agg(key) AS k, count(*) AS n FROM own GROUP BY class
), known AS MATERIALIZED (
  -- each property name of a class with the names it matches
  SELECT class, array_agg(a) AS a, array_agg(b) AS b FROM (SELECT class, key AS a, key AS b FROM own UNION SELECT o.class, l.a, l.b FROM own o JOIN learned l ON l.a = o.key) z GROUP BY class
), pair AS MATERIALIZED (
  SELECT n.a, n.b, n.how, s.shared, s.names FROM near n LEFT JOIN known x ON x.class = n.a LEFT JOIN keys y ON y.class = n.b
  CROSS JOIN LATERAL (SELECT count(DISTINCT u.a) AS shared, string_agg(DISTINCT u.a, ', ') AS names FROM unnest(x.a, x.b) u(a, b) WHERE u.b = ANY (y.k)) s
), fit AS MATERIALIZED (
  SELECT p.*, (CASE how WHEN 'same' THEN 60 WHEN 'alias' THEN 55 ELSE 30 END + 10 * least(shared, 4))::int AS score
  FROM pair p
  -- without an equal name, the properties have to fit: at least two, and a third of the smaller class
  WHERE how <> 'part' OR (shared >= 2 AND shared * 3 >= (SELECT min(n) FROM keys WHERE class IN (p.a, p.b)))
), twoway AS MATERIALIZED (SELECT a, b, how, shared, names, score FROM fit UNION SELECT b, a, how, shared, names, score FROM fit
), equal AS MATERIALIZED (
  -- the best class of each source that has the same name as a partner
  SELECT o.b, c.source, max(least(shared, 4)) AS shared FROM twoway o JOIN c ON c.id = o.a WHERE how = 'same' GROUP BY 1, 2
), open AS MATERIALIZED (
  SELECT x.* FROM twoway x JOIN c ca ON ca.id = x.a JOIN c cb ON cb.id = x.b
  -- large APIs have many variants of a class (customer shipping address). They add nothing if the plain one fits as well
  LEFT JOIN equal ea ON ea.b = x.b AND ea.source = ca.source LEFT JOIN equal eb ON eb.b = x.a AND eb.source = cb.source
  WHERE (x.how <> 'part' OR greatest(ea.shared, eb.shared, -1) < least(x.shared, 4)) AND NOT EXISTS (SELECT 1 FROM class_link l WHERE l.status = 'rejected' AND l.class1 = least(x.a, x.b) AND l.class2 = greatest(x.a, x.b))
), hub AS MATERIALIZED (
  -- how good a hub a class is: how many other sources it fits, then how many its source reaches
  SELECT o.a AS id, 1000 * count(DISTINCT cb.source) + 10 * max(r.n) + least(9, max(o.shared)) AS n
  FROM open o JOIN c ca ON ca.id = o.a JOIN c cb ON cb.id = o.b
  JOIN (SELECT ca.source, count(DISTINCT cb.source) AS n FROM open JOIN c ca ON ca.id = a JOIN c cb ON cb.id = b GROUP BY 1) r ON r.source = ca.source GROUP BY 1
), best AS (
  SELECT DISTINCT ON (o.a) o.* FROM open o JOIN hub x ON x.id = o.a JOIN hub y ON y.id = o.b
  WHERE (y.n, o.b) > (x.n, o.a) ORDER BY o.a, o.score + y.n / 100 DESC, y.n DESC, o.b DESC
), grp AS MATERIALIZED (SELECT * FROM class_groups('{declared,approved}'))
INSERT INTO class_link(id, class1, class2, status, score, reason)
SELECT least(a, b) || ' = ' || greatest(a, b), least(a, b), greatest(a, b), 'suggested', score,
  CASE how WHEN 'same' THEN 'same name' WHEN 'alias' THEN 'the description gives the other name' ELSE 'similar name' END
  || CASE WHEN shared > 0 THEN ', shared properties: ' || names ELSE ', no shared properties' END
FROM (
  -- one link is enough to join two groups
  SELECT DISTINCT ON (least(coalesce(x.hub, a), coalesce(y.hub, b)), greatest(coalesce(x.hub, a), coalesce(y.hub, b))) best.* FROM best LEFT JOIN grp x ON x.id = a LEFT JOIN grp y ON y.id = b
  WHERE x.hub IS NULL OR y.hub IS NULL OR x.hub <> y.hub ORDER BY least(coalesce(x.hub, a), coalesce(y.hub, b)), greatest(coalesce(x.hub, a), coalesce(y.hub, b)), score DESC, a, b
) z
ON CONFLICT DO NOTHING
