-- the classes of a source with the class of a vocabulary that means the same. approved: no link on the way is only suggested.
-- A group can hold several classes of the vocabulary. The best one is approved, linked directly or has the same name
WITH every AS MATERIALIZED (SELECT * FROM class_groups('{suggested,declared,approved}')
), sure AS MATERIALIZED (SELECT * FROM class_groups('{declared,approved}'))
SELECT DISTINCT ON (a.id) a.id || '' AS id, a.name || '' AS name, b.id || '' AS term, b.iri || '' AS iri, coalesce(s1.hub = s2.hub, false) AS approved
FROM class a JOIN every e1 ON e1.id = a.id JOIN every e2 ON e2.hub = e1.hub JOIN class b ON b.id = e2.id AND b.source = ${vocabulary}
LEFT JOIN sure s1 ON s1.id = a.id LEFT JOIN sure s2 ON s2.id = b.id
LEFT JOIN class_link l ON l.status IN ('suggested', 'declared', 'approved') AND ((l.class1 = a.id AND l.class2 = b.id) OR (l.class1 = b.id AND l.class2 = a.id))
WHERE a.source = ${source} AND b.iri LIKE '%://%'
ORDER BY a.id, coalesce(s1.hub = s2.hub, false) DESC, l.id IS NOT NULL DESC, a.key = b.key DESC, b.id
