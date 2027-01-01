-- the other classes in the group of a class. Approved means that only approved links lead there
SELECT k.id || '' AS id, k.name || '' AS name, s.id || '' AS source_id, s.title || '' AS source, k.description || '' AS description, k.id = g.hub AS hub,
  CASE WHEN EXISTS (SELECT 1 FROM class_groups('{approved}') a JOIN class_groups('{approved}') b ON b.hub = a.hub WHERE a.id = ${class} AND b.id = k.id) THEN 'approved' ELSE 'suggested' END AS status
FROM class_groups('{suggested,approved}') g JOIN class_groups('{suggested,approved}') me ON me.hub = g.hub AND me.id = ${class} JOIN class k ON k.id = g.id JOIN source s ON s.id = k.source
WHERE k.id <> ${class} ORDER BY hub DESC, status, s.title, k.name
