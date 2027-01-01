WITH syn AS (
  SELECT r.id AS relation, r.concept, trim(w) AS word FROM concept_relation r, unnest(string_to_array(r.synonyms, ',')) w
), f AS (
  SELECT f.id, f.structure, f.description, regexp_replace(lower(f.path), '[^a-z0-9]', '', 'g') AS norm
  FROM field f JOIN structure s ON s.id = f.structure JOIN source o ON o.id = f.source
  WHERE f.path NOT LIKE '%.%' AND f.seen_at >= o.loaded_at
), hit AS (
  -- a field matches by its name, or else because the first words of its description name the meaning
  SELECT f.id AS field, f.structure, syn.relation, syn.concept, min(CASE WHEN f.norm = syn.word THEN 1 ELSE 2 END) AS how
  FROM f JOIN syn ON f.norm = syn.word
    OR (length(syn.word) > 3 AND left(lower(f.description), 90) ~ ('\m' || syn.word || '\M') AND f.norm NOT IN (SELECT word FROM syn))
  GROUP BY 1, 2, 3, 4
), best AS (
  -- one relation per field. A name match wins, and a description only counts for a meaning no other field of the structure has by name
  SELECT DISTINCT ON (field) * FROM hit h
  WHERE how = 1 OR NOT EXISTS (SELECT 1 FROM hit n WHERE n.structure = h.structure AND n.relation = h.relation AND n.how = 1)
  ORDER BY field, how, relation
), cand AS (
  SELECT b.concept, b.structure, count(DISTINCT b.relation) AS covered, count(DISTINCT b.relation) FILTER (WHERE how = 1) AS by_name,
    (SELECT count(*) FROM concept_relation r WHERE r.concept = b.concept) AS total,
    (SELECT count(*) FROM f WHERE f.structure = b.structure) AS fields
  FROM best b GROUP BY 1, 2
), scored AS (
  -- F-measure of "how much of the concept is covered" and "how much of the structure is about the concept"
  SELECT c.*, round(200.0 * covered / (total + greatest(fields, covered)))::int AS score FROM cand c WHERE by_name >= 3
)
SELECT b.relation || '|' || b.field AS id, b.relation || '' AS relation, b.field || '' AS field, 'close' AS match, 'suggested' AS status, 'rule' AS origin,
  CASE WHEN b.how = 1 THEN 100 ELSE 60 END AS score, CASE WHEN b.how = 1 THEN 'name' ELSE 'description' END AS reason
FROM best b JOIN scored s ON s.structure = b.structure AND s.concept = b.concept LEFT JOIN field_match m ON m.id = b.relation || '|' || b.field
WHERE s.score >= 45 AND coalesce(m.status, 'suggested') = 'suggested'
