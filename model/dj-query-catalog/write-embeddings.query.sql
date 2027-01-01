-- saves the vectors with length 1, and the signs of their numbers as bits for a quick comparison
INSERT INTO embedding(key, vector, bits)
SELECT r.key, array_agg((v / n)::real ORDER BY o), string_agg(CASE WHEN v > 0 THEN '1' ELSE '0' END, '' ORDER BY o)::bit varying
FROM json_to_recordset(CAST(${rows} AS json)) AS r(key text, vector double precision[]) CROSS JOIN LATERAL (SELECT sqrt(sum(x * x)) AS n FROM unnest(r.vector) x) l CROSS JOIN LATERAL unnest(r.vector) WITH ORDINALITY u(v, o)
GROUP BY r.key ON CONFLICT DO NOTHING
