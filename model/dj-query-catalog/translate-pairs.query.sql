-- for two classes of one group: which property of the first becomes which property of the second. Links pass along through the group, and a chain is as good as its weakest link.
-- Suggestions that only rest on similar descriptions are often wrong, so they don't count until somebody approves them.
-- nested1 and nested2: the classes inside the two properties, if these are linked, too
WITH RECURSIVE g AS MATERIALIZED (SELECT * FROM class_groups('{suggested,declared,approved}')
), member AS MATERIALIZED (SELECT x.id FROM g x JOIN g me ON me.hub = x.hub WHERE me.id = ${from}
), has AS MATERIALIZED (SELECT DISTINCT p.id FROM member m CROSS JOIN LATERAL ancestors(m.id) a(id) JOIN property p ON p.class = a.id
), good AS MATERIALIZED (
  SELECT property1 AS a, property2 AS b, status <> 'suggested' AS ok, CASE WHEN status = 'suggested' THEN score ELSE 100 END AS score FROM property_link
  WHERE status IN ('declared', 'approved') OR (status = 'suggested' AND coalesce(reason, '') NOT LIKE 'similar description%')
), edge AS MATERIALIZED (
  SELECT a, b, ok, score FROM good UNION ALL SELECT b, a, ok, score FROM good
), reach(p, x, score, ok, steps) AS (
  SELECT p.id, p.id, 100, true, 0 FROM ancestors(${from}) a(id) JOIN property p ON p.class = a.id
  UNION SELECT r.p, e.b, least(r.score, e.score), r.ok AND e.ok, r.steps + 1 FROM reach r JOIN edge e ON e.a = r.x AND e.b IN (SELECT id FROM has) WHERE r.steps < 6
), pair AS (
  SELECT DISTINCT ON (r.p, r.x) r.p, r.x, r.score, r.ok, r.steps, a.key = b.key AS same, length(b.name) AS long, length(a.name) AS long1
  FROM reach r JOIN property b ON b.id = r.x AND b.class IN (SELECT ancestors(${to})) JOIN property a ON a.id = r.p ORDER BY r.p, r.x, r.ok DESC, r.score DESC, r.steps
), ranked AS (
  SELECT *, row_number() OVER (PARTITION BY p ORDER BY ok DESC, same DESC, score DESC, steps, long, x) AS rp, row_number() OVER (PARTITION BY x ORDER BY ok DESC, same DESC, score DESC, steps, long1, p) AS rx FROM pair
)
SELECT a.name || '' AS name1, b.name || '' AS name2, r.ok AND true AS approved, r.score + 0 AS score, n.id1 || '' AS nested1, n.id2 || '' AS nested2
FROM ranked r JOIN property a ON a.id = r.p JOIN property b ON b.id = r.x
LEFT JOIN LATERAL (SELECT x.id AS id1, y.id AS id2 FROM g x JOIN g y ON y.hub = x.hub WHERE x.id = ANY (string_to_array(a.targets, ' ')) AND y.id = ANY (string_to_array(b.targets, ' ')) ORDER BY x.id, y.id LIMIT 1) n ON true
WHERE r.rp = 1 AND r.rx = 1 ORDER BY a.name
