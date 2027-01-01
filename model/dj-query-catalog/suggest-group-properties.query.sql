-- properties that found no partner in the linked classes look for one in the other classes of their group:
-- the hub may have no such property, or a name for it that nobody else uses
WITH learned AS MATERIALIZED (
  SELECT a.key AS a, b.key AS b FROM property_link l JOIN property a ON a.id = l.property1 JOIN property b ON b.id = l.property2 WHERE l.status IN ('approved', 'declared') AND a.key <> b.key
  UNION SELECT b.key, a.key FROM property_link l JOIN property a ON a.id = l.property1 JOIN property b ON b.id = l.property2 WHERE l.status IN ('approved', 'declared') AND a.key <> b.key
), member AS MATERIALIZED (
  SELECT g.hub, s.publisher, p.id, p.class, p.key, described(p.description) AS about, NOT EXISTS (SELECT 1 FROM property_link l WHERE l.status <> 'rejected' AND p.id IN (l.property1, l.property2)) AS free
  FROM class_groups('{suggested,declared,approved}') g JOIN class k ON k.id = g.id JOIN source s ON s.id = k.source JOIN property p ON p.class = g.id
  WHERE p.name NOT LIKE '%.%' AND p.key NOT IN ('id', 'object', 'link', 'metadata', 'livemode', 'type', 'deleted')
), pair AS MATERIALIZED (
  SELECT x.id AS a, y.id AS b, CASE WHEN x.key = y.key THEN 80 WHEN (x.key, y.key) IN (SELECT a, b FROM learned) THEN 75 ELSE 50 END AS score
  FROM member x JOIN member y ON y.hub = x.hub AND y.publisher <> x.publisher
  WHERE x.free AND (x.key = y.key OR (x.key, y.key) IN (SELECT a, b FROM learned) OR x.key = ANY (y.about) OR y.key = ANY (x.about))
    AND NOT EXISTS (SELECT 1 FROM property_link l WHERE l.property1 = least(x.id, y.id) AND l.property2 = greatest(x.id, y.id))
), best AS (
  -- all choose the partner that most others fit, so these properties get a hub, too
  SELECT DISTINCT ON (a) a, b, score FROM pair JOIN (SELECT b, count(*) AS n FROM pair GROUP BY b) z USING (b) ORDER BY a, score DESC, n DESC, b
)
INSERT INTO property_link(id, property1, property2, status, score, reason)
SELECT DISTINCT ON (1) least(a, b) || ' = ' || greatest(a, b), least(a, b), greatest(a, b), 'suggested', score,
  CASE score WHEN 80 THEN 'same name' WHEN 75 THEN 'names linked before' ELSE 'found in the description' END
FROM best ORDER BY 1, score DESC
ON CONFLICT DO NOTHING
