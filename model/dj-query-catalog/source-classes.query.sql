-- the classes of a source, linked ones first, with the hub of their group
SELECT k.id || '' AS id, k.name || '' AS name, k.description || '' AS description, k.deprecated AND true AS deprecated, (SELECT count(*) FROM property p WHERE p.class = k.id) AS properties,
  g.hub || '' AS hub, h.name || '' AS hub_name, s.title || '' AS hub_source
FROM class k LEFT JOIN class_groups('{suggested,declared,approved}') g ON g.id = k.id LEFT JOIN class h ON h.id = g.hub LEFT JOIN source s ON s.id = h.source
WHERE k.source = ${source} ORDER BY g.hub IS NULL, k.name
