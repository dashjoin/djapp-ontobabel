SELECT s.id || '' AS id, s.title || '' AS title, p.id || '' AS publisher_id, p.name || '' AS publisher, s.format || '' AS format, s.version || '' AS version, s.url || '' AS url, s.loaded_at + interval '0' AS loaded,
  (SELECT count(*) FROM class k WHERE k.source = s.id) AS classes, (SELECT count(*) FROM property f JOIN class k ON k.id = f.class WHERE k.source = s.id) AS properties,
  (SELECT count(DISTINCT k.id) FROM class k JOIN class_link l ON k.id IN (l.class1, l.class2) WHERE k.source = s.id AND l.status <> 'rejected') AS linked
FROM source s LEFT JOIN publisher p ON p.id = s.publisher ORDER BY linked DESC, s.title
