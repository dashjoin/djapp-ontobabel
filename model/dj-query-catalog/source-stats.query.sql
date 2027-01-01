SELECT o.id || '' AS id, o.title || '' AS title, o.cluster || '' AS cluster, o.format || '' AS format, o.standing || '' AS standing, o.version || '' AS version, o.license || '' AS license, o.loaded_at + interval '0' AS loaded,
  count(s.id) AS structures, coalesce(sum(s.field_count), 0)::int AS fields
FROM source o LEFT JOIN structure s ON s.source = o.id AND s.seen_at >= o.loaded_at
GROUP BY o.id, o.title, o.cluster, o.format, o.standing, o.version, o.license, o.loaded_at ORDER BY o.format DESC, o.title
