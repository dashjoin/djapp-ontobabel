-- the properties of a class, inherited ones included. structured: its value is an object, not a text or a number. choice: one of a list of values
SELECT DISTINCT ON (p.name) p.name || '' AS name, p.type || '' AS type, p.required AND true AS required, left(p.description, 600) || '' AS description, p.iri || '' AS iri,
  coalesce(p.type !~ 'Text|string|integer|number|boolean|URL|langString' AND (p.type = 'object' OR EXISTS (SELECT 1 FROM property q WHERE q.class = ANY (string_to_array(p.targets, ' ')))), false) AS structured,
  coalesce(p.type = 'reference' AND NOT EXISTS (SELECT 1 FROM property q WHERE q.class = ANY (string_to_array(p.targets, ' '))), false) AS choice
FROM ancestors(${class}) a(id) JOIN property p ON p.class = a.id WHERE p.name NOT LIKE '%.%' ORDER BY p.name, p.class <> ${class}
