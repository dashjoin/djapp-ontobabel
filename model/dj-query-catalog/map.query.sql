-- one row per concept and source of a cluster; ontologies first, then the sources with the most matches
SELECT c.id || '' AS concept_id, c.name || '' AS concept, o.title || '' AS source,
  count(m.id) FILTER (WHERE m.status = 'confirmed') AS confirmed, count(m.id) FILTER (WHERE m.status = 'suggested') AS suggested
FROM concept c CROSS JOIN source o LEFT JOIN structure s ON s.source = o.id LEFT JOIN structure_match m ON m.structure = s.id AND m.concept = c.id
WHERE coalesce(c.cluster, ${cluster}) = ${cluster} AND coalesce(o.cluster, ${cluster}) = ${cluster}
GROUP BY c.id, c.name, c.sort, o.title, o.format ORDER BY c.sort, o.format DESC, sum(count(m.id)) OVER (PARTITION BY o.title) DESC, o.title
