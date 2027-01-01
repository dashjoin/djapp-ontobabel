-- the fields of a structure, with the meaning they were matched to, matched ones first
SELECT f.id || '' AS id, f.path || '' AS field, f.type || '' AS type, f.required AND true AS required, f.description || '' AS description,
  (SELECT string_agg(r.name || CASE WHEN m.status = 'suggested' THEN ' ?' ELSE '' END, ', ' ORDER BY r.sort) FROM field_match m JOIN concept_relation r ON r.id = m.relation
   WHERE m.field = f.id AND m.status IN ('suggested', 'confirmed')) AS meaning
FROM field f WHERE f.structure = ${structure} ORDER BY EXISTS (SELECT 1 FROM field_match m WHERE m.field = f.id AND m.status IN ('suggested', 'confirmed')) DESC, f.path
