-- what each source calls the parts of a cluster: its best structure, confirmed first, then by score. Terms in use win over deprecated ones
SELECT DISTINCT ON (c.sort, c.id, o.title) c.id || '' AS concept_id, c.name || '' AS concept, o.title || '' AS source, s.id || '' AS structure_id,
  s.name || CASE WHEN m.status = 'suggested' THEN ' ?' ELSE '' END AS name, coalesce(s.deprecated, false) AND true AS deprecated
FROM concept c JOIN structure_match m ON m.concept = c.id AND m.status IN ('suggested', 'confirmed') JOIN structure s ON s.id = m.structure JOIN source o ON o.id = s.source
WHERE c.cluster = ${cluster} AND c.type = 'part'
ORDER BY c.sort, c.id, o.title, m.status, m.score DESC, coalesce(s.deprecated, false), length(s.name), s.id
