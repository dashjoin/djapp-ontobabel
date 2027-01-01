SELECT (SELECT count(*) FROM source) AS sources, (SELECT count(*) FROM class) AS classes, (SELECT count(*) FROM property) AS properties,
  (SELECT count(*) FROM class_link WHERE status = 'approved') + (SELECT count(*) FROM property_link WHERE status = 'approved') AS links,
  (SELECT count(*) FROM class_link WHERE status = 'declared') + (SELECT count(*) FROM property_link WHERE status = 'declared') AS declared
