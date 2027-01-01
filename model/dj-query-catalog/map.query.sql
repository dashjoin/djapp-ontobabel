-- one row per concept and source
SELECT c.name || '' AS concept, o.title || '' AS source,
  count(m.id) FILTER (WHERE m.status = 'confirmed') AS confirmed, count(m.id) FILTER (WHERE m.status = 'suggested') AS suggested
FROM concept c CROSS JOIN source o LEFT JOIN structure s ON s.source = o.id LEFT JOIN structure_match m ON m.structure = s.id AND m.concept = c.id
GROUP BY c.name, c.sort, o.title, o.format ORDER BY c.sort, o.format DESC, o.title
