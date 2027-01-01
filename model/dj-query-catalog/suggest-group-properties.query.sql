-- properties that found no partner in the linked classes look for one in the other classes of their group:
-- the hub may have no such property, or a name for it that nobody else uses. Linked properties look for others with the same name that they are not connected with
WITH RECURSIVE edge AS MATERIALIZED (
  SELECT property1 AS a, property2 AS b FROM property_link WHERE status <> 'rejected' UNION SELECT property2, property1 FROM property_link WHERE status <> 'rejected'
), reach(a, b) AS (SELECT a, a FROM edge UNION SELECT r.a, e.b FROM reach r JOIN edge e ON e.a = r.b
), island AS MATERIALIZED (SELECT a AS id, min(b) AS island FROM reach GROUP BY a
), learned AS MATERIALIZED (
  SELECT a.key AS a, b.key AS b FROM property_link l JOIN property a ON a.id = l.property1 JOIN property b ON b.id = l.property2 WHERE l.status IN ('approved', 'declared') AND a.key <> b.key
  UNION SELECT b.key, a.key FROM property_link l JOIN property a ON a.id = l.property1 JOIN property b ON b.id = l.property2 WHERE l.status IN ('approved', 'declared') AND a.key <> b.key
), member AS MATERIALIZED (
  SELECT g.hub, s.publisher, p.id, p.class, p.key, described(p.description) AS about, i.id IS NULL AS free, coalesce(i.island, p.id) AS island
  FROM class_groups('{suggested,declared,approved}') g JOIN class k ON k.id = g.id JOIN source s ON s.id = k.source JOIN property p ON p.class = g.id LEFT JOIN island i ON i.id = p.id
  WHERE p.name NOT LIKE '%.%' AND p.key NOT IN ('id', 'object', 'link', 'metadata', 'livemode', 'type', 'deleted')
), pair AS MATERIALIZED (
  SELECT x.id AS a, y.id AS b, x.island AS ia, y.island AS ib, CASE WHEN x.key = y.key THEN 80 WHEN (x.key, y.key) IN (SELECT a, b FROM learned) THEN 75 ELSE 50 END AS score
  FROM member x JOIN member y ON y.hub = x.hub AND y.publisher <> x.publisher AND y.island <> x.island
  WHERE (x.key = y.key OR (x.key, y.key) IN (SELECT a, b FROM learned) OR x.free AND (x.key = ANY (y.about) OR y.key = ANY (x.about)))
    AND NOT EXISTS (SELECT 1 FROM property_link l WHERE l.property1 = least(x.id, y.id) AND l.property2 = greatest(x.id, y.id))
), best AS (
  -- all choose the partner that most others fit, so these properties get a hub, too
  SELECT DISTINCT ON (ia) a, b, ia, ib, score FROM pair JOIN (SELECT b, count(*) AS n FROM pair GROUP BY b) z USING (b) ORDER BY ia, score DESC, n DESC, b, a
), one AS (
  -- one link is enough to join two
  SELECT DISTINCT ON (least(ia, ib), greatest(ia, ib)) * FROM best ORDER BY least(ia, ib), greatest(ia, ib), score DESC, a
)
INSERT INTO property_link(id, property1, property2, status, score, reason)
SELECT DISTINCT ON (1) least(a, b) || ' = ' || greatest(a, b), least(a, b), greatest(a, b), 'suggested', score,
  CASE score WHEN 80 THEN 'same name' WHEN 75 THEN 'names linked before' ELSE 'found in the description' END
FROM one ORDER BY 1, score DESC
ON CONFLICT DO NOTHING
