-- pairs of properties in the same group, but of different publishers, whose descriptions are alike. The bits rule out most pairs before the exact comparison: pairs this alike differ in at most 20% of them
WITH gone AS (
  DELETE FROM embedding WHERE key NOT IN (SELECT md5(${model} || property_text(name, description)) FROM property WHERE description IS NOT NULL)
), old AS (DELETE FROM similar_property RETURNING id
), p AS MATERIALIZED (SELECT c.hub, c.publisher, c.id, e.vector, e.bits FROM comparable_properties() c JOIN embedding e ON e.key = md5(${model} || property_text(c.name, c.description))
), near AS MATERIALIZED (
  SELECT x.id AS a, y.id AS b, x.vector AS va, y.vector AS vb FROM p x JOIN p y ON y.hub = x.hub AND y.publisher <> x.publisher AND x.id < y.id AND bit_count(x.bits # y.bits) < length(x.bits) * 0.21
)
INSERT INTO similar_property(id, property1, property2, similarity)
SELECT least(a, b) || ' = ' || greatest(a, b), least(a, b), greatest(a, b), s FROM near CROSS JOIN LATERAL (SELECT dot(va, vb) AS s) d WHERE s >= 0.85
ON CONFLICT (id) DO UPDATE SET similarity = excluded.similarity
