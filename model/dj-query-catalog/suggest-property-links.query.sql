-- suggests links between the properties of linked classes, inherited ones included. Each property gets at most one partner per pair of classes
WITH learned AS MATERIALIZED (
  SELECT a.key AS a, b.key AS b FROM property_link l JOIN property a ON a.id = l.property1 JOIN property b ON b.id = l.property2 WHERE l.status IN ('approved', 'declared') AND a.key <> b.key
  UNION SELECT b.key, a.key FROM property_link l JOIN property a ON a.id = l.property1 JOIN property b ON b.id = l.property2 WHERE l.status IN ('approved', 'declared') AND a.key <> b.key
), side AS MATERIALIZED (
  SELECT l.id AS link, k.class, p.id, p.name, p.key, described(p.description) AS about
  FROM class_link l CROSS JOIN LATERAL (VALUES (1, l.class1), (2, l.class2)) k(class, id) CROSS JOIN LATERAL ancestors(k.id) a(id) JOIN property p ON p.class = a.id
  WHERE l.status <> 'rejected' AND p.name NOT LIKE '%.%' AND p.key NOT IN ('id', 'object', 'link', 'metadata', 'livemode', 'type', 'deleted')
), pair AS MATERIALIZED (
  SELECT x.link, x.id AS a, y.id AS b, CASE WHEN x.key = y.key THEN 80 WHEN (x.key, y.key) IN (SELECT a, b FROM learned) THEN 75 WHEN x.key = ANY (y.about) OR y.key = ANY (x.about) THEN 50 ELSE 45 END AS score
  FROM side x JOIN side y ON y.link = x.link AND x.class = 1 AND y.class = 2
  WHERE x.key = y.key OR (x.key, y.key) IN (SELECT a, b FROM learned)
    -- or the description of one is about the name of the other: "A city, town, or village"
    OR x.key = ANY (y.about) OR y.key = ANY (x.about)
    -- or both descriptions list the same names: "The city or town"
    OR (x.about && y.about AND (SELECT count(*) FROM (SELECT unnest(x.about) INTERSECT SELECT unnest(y.about)) i) > 1)
), ranked AS (
  SELECT *, row_number() OVER (PARTITION BY link, a ORDER BY score DESC, b) AS ra, row_number() OVER (PARTITION BY link, b ORDER BY score DESC, a) AS rb FROM pair
)
INSERT INTO property_link(id, property1, property2, status, score, reason)
SELECT DISTINCT ON (1) least(a, b) || ' = ' || greatest(a, b), least(a, b), greatest(a, b), 'suggested', score,
  CASE score WHEN 80 THEN 'same name' WHEN 75 THEN 'names linked before' WHEN 50 THEN 'found in the description' ELSE 'similar description' END
FROM ranked WHERE ra = 1 AND rb = 1 ORDER BY 1, score DESC
ON CONFLICT DO NOTHING
