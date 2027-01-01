-- descriptions that the model hasn't read yet, in batches of 64
SELECT key, text, (row_number() OVER (ORDER BY key) - 1) / 64 AS batch
FROM (SELECT DISTINCT md5(${model} || property_text(name, description)) AS key, property_text(name, description) AS text FROM comparable_properties()) t
WHERE NOT EXISTS (SELECT 1 FROM embedding e WHERE e.key = t.key) ORDER BY key
