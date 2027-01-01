-- the same for properties. An ontology has one row per class that uses a property, so the one in a linked class is taken
WITH up AS MATERIALIZED (SELECT DISTINCT g.hub, a.id AS class FROM class_groups('{declared,approved}') g CROSS JOIN LATERAL ancestors(g.id) a(id)
), p AS MATERIALIZED (SELECT p.id, p.class, k.source, iri_key(p.iri) AS iri, p.same_as FROM property p JOIN class k ON k.id = p.class WHERE p.iri IS NOT NULL OR p.same_as IS NOT NULL
), pair AS (
  SELECT coalesce(p.iri, p.id) || ' ' || p.source || ' ' || t.iri || ' ' || t.source || ' declared' AS statement, p.id AS a, p.class AS ca, t.id AS b, t.class AS cb, t.iri, 'declared by ' || s.title AS reason FROM p JOIN source s ON s.id = p.source CROSS JOIN LATERAL unnest(string_to_array(p.same_as, ' ')) x JOIN p t ON t.iri = iri_key(x) AND t.source <> p.source
  UNION ALL SELECT p.iri || ' ' || p.source || ' ' || t.source, p.id, p.class, t.id, t.class, t.iri, 'same IRI' FROM p JOIN p t ON t.iri = p.iri AND t.source <> p.source
), best AS (
  -- one statement about two properties can fit many classes: take the linked ones, or else just one
  SELECT DISTINCT ON (statement, CASE WHEN linked THEN a END) * FROM (SELECT *, bool_or(linked) OVER (PARTITION BY statement) AS any_linked FROM (SELECT *, EXISTS (SELECT 1 FROM up x JOIN up y ON y.hub = x.hub WHERE x.class = ca AND y.class = cb) AS linked FROM pair) y) z
  -- common properties such as rdfs:label say nothing about classes that are not linked
  WHERE linked OR (NOT any_linked AND reason <> 'same IRI') ORDER BY statement, CASE WHEN linked THEN a END, b, a
)
INSERT INTO property_link(id, property1, property2, status, score, reason)
SELECT least(a, b) || ' = ' || greatest(a, b), least(a, b), greatest(a, b), 'declared', 100, string_agg(DISTINCT reason, ', ') FROM best GROUP BY 1, 2, 3
ON CONFLICT DO NOTHING
