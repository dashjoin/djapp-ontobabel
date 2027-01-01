-- the structures of a source, those on the map first
SELECT s.id || '' AS id, s.name || '' AS name, s.kind || '' AS kind, s.field_count + 0 AS fields, s.description || '' AS description,
  (SELECT string_agg(c.name || CASE WHEN m.status = 'suggested' THEN ' ?' ELSE '' END, ', ' ORDER BY c.sort) FROM structure_match m JOIN concept c ON c.id = m.concept
   WHERE m.structure = s.id AND m.status IN ('suggested', 'confirmed')) AS concept
FROM structure s WHERE s.source = ${source} ORDER BY concept NULLS LAST, s.name
