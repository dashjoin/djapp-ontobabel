-- links that the files themselves state: a class names an equal one, or two sources describe the class with the same IRI
WITH target AS MATERIALIZED (SELECT DISTINCT ON (iri_key(iri)) iri_key(iri) AS iri, id, source FROM class WHERE iri IS NOT NULL ORDER BY 1, id
), pair AS (
  SELECT k.id AS a, t.id AS b, 'declared by ' || s.title AS reason FROM class k JOIN source s ON s.id = k.source CROSS JOIN LATERAL unnest(string_to_array(k.same_as, ' ')) x JOIN target t ON t.iri = iri_key(x) AND t.source <> k.source
  UNION ALL SELECT k.id, t.id, 'same IRI' FROM class k JOIN target t ON t.iri = iri_key(k.iri) AND t.source <> k.source
)
INSERT INTO class_link(id, class1, class2, status, score, reason)
SELECT least(a, b) || ' = ' || greatest(a, b), least(a, b), greatest(a, b), 'declared', 100, string_agg(DISTINCT reason, ', ') FROM pair GROUP BY 1, 2, 3
-- a person's decision counts more
ON CONFLICT DO NOTHING
