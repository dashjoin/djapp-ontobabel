-- all classes that can be translated, with the group they are in. sources: how many publishers the group has
SELECT k.id || '' AS id, k.name || '' AS name, s.title || '' AS source, g.hub || '' AS hub, h.name || '' AS "group", count(*) OVER (PARTITION BY g.hub) AS classes, n.publishers
FROM class_groups('{suggested,declared,approved}') g JOIN class k ON k.id = g.id JOIN source s ON s.id = k.source JOIN class h ON h.id = g.hub
JOIN (SELECT g.hub, count(DISTINCT s.publisher) AS publishers FROM class_groups('{suggested,declared,approved}') g JOIN class k ON k.id = g.id JOIN source s ON s.id = k.source GROUP BY g.hub) n ON n.hub = g.hub
ORDER BY n.publishers DESC, h.name, g.hub, s.title, k.name
