-- groups of linked classes, named after their hub
SELECT g.hub || '' AS hub, h.name || '' AS name, hs.title || '' AS source,
  (SELECT string_agg(DISTINCT n.name, ', ') FROM class_groups('{suggested,approved}') m JOIN class n ON n.id = m.id WHERE m.hub = g.hub AND n.name <> h.name) AS also,
  count(DISTINCT k.source) AS sources, count(*) AS classes,
  (SELECT count(*) FROM class_link l JOIN class_groups('{suggested,approved}') m ON m.id = l.class1 WHERE m.hub = g.hub AND l.status = 'approved') AS approved,
  (SELECT count(*) FROM class_link l JOIN class_groups('{suggested,approved}') m ON m.id = l.class1 WHERE m.hub = g.hub AND l.status = 'suggested') AS open
FROM class_groups('{suggested,approved}') g JOIN class k ON k.id = g.id JOIN class h ON h.id = g.hub JOIN source hs ON hs.id = h.source
GROUP BY g.hub, h.name, hs.title ORDER BY sources DESC, classes DESC, h.name, g.hub
