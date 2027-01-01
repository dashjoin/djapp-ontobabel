-- per meaning and source: the field of the source's best structure (confirmed first, then by score)
WITH pick AS (
  SELECT DISTINCT ON (s.source) s.source, m.structure, m.status FROM structure_match m JOIN structure s ON s.id = m.structure
  WHERE m.concept = ${concept} AND m.status IN ('suggested', 'confirmed')
  ORDER BY s.source, m.status, m.score DESC, length(s.id)
)
SELECT r.name || '' AS meaning, o.title || '' AS source, o.format || '' AS format, s.id || '' AS structure_id, s.name || '' AS structure,
  string_agg(f.path || CASE WHEN fm.status = 'suggested' THEN ' ?' ELSE '' END, ', ' ORDER BY fm.score DESC, f.path) AS fields, r.sort + 0 AS sort
FROM pick p JOIN structure s ON s.id = p.structure JOIN source o ON o.id = p.source
CROSS JOIN concept_relation r
LEFT JOIN (field_match fm JOIN field f ON f.id = fm.field AND fm.status IN ('suggested', 'confirmed')) ON fm.relation = r.id AND f.structure = p.structure
WHERE r.concept = ${concept}
GROUP BY r.name, r.sort, o.title, o.format, s.id, s.name ORDER BY r.sort, o.format DESC, o.title
