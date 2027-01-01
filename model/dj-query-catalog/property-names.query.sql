-- the properties of a class, inherited ones included, each with the properties of the other classes in its group that mean the same
WITH RECURSIVE member AS MATERIALIZED (
  SELECT g.id FROM class_groups('{suggested,declared,approved}') g JOIN class_groups('{suggested,declared,approved}') me ON me.hub = g.hub WHERE me.id = ${class} UNION SELECT ${class}
), has AS MATERIALIZED (SELECT m.id AS class, p.id AS property FROM member m CROSS JOIN LATERAL ancestors(m.id) a(id) JOIN property p ON p.class = a.id
), edge AS MATERIALIZED (
  SELECT property1 AS a, property2 AS b, status <> 'suggested' AS ok FROM property_link WHERE status <> 'rejected' UNION ALL SELECT property2, property1, status <> 'suggested' FROM property_link WHERE status <> 'rejected'
), reach(p, x, ok) AS (
  SELECT property, property, true FROM has WHERE class = ${class} UNION SELECT r.p, e.b, r.ok AND e.ok FROM reach r JOIN edge e ON e.a = r.x AND e.b IN (SELECT property FROM has)
), other AS (
  SELECT r.p, h.class, r.x, bool_or(r.ok) AS ok FROM reach r JOIN has h ON h.property = r.x AND h.class <> ${class} GROUP BY 1, 2, 3
)
SELECT p.id || '' AS id, p.name || '' AS name, p.type || '' AS type, p.required AND true AS required, p.description || '' AS description, CASE WHEN p.class <> ${class} THEN c.name END AS inherited,
  o.class || '' AS other_class, s.title || '' AS other_source, q.id || '' AS other_id, q.name || '' AS other, o.ok AND true AS approved
FROM has h JOIN property p ON p.id = h.property JOIN class c ON c.id = p.class LEFT JOIN other o ON o.p = p.id LEFT JOIN property q ON q.id = o.x LEFT JOIN class k ON k.id = o.class LEFT JOIN source s ON s.id = k.source
WHERE h.class = ${class} ORDER BY o.p IS NULL, p.class <> ${class}, p.name, s.title, q.name
