WITH syn AS (
  SELECT r.id AS relation, r.concept, trim(w) AS word FROM concept_relation r, unnest(string_to_array(r.synonyms, ',')) w
), f AS (
  SELECT f.id, f.structure, f.description, regexp_replace(lower(f.path), '[^a-z0-9]', '', 'g') AS norm
  FROM field f JOIN structure s ON s.id = f.structure JOIN source o ON o.id = f.source
  WHERE f.path NOT LIKE '%.%' AND f.seen_at >= o.loaded_at
), named AS (
  -- structures called like the concept: 2 = exactly ("refund"), 1 = a kind of it, by the last word ("fee_refund", "issuing.dispute"), ignoring words that say nothing ("dispute_info")
  SELECT c.id AS concept, s.id AS structure, max(CASE WHEN regexp_replace(lower(s.name), '[^a-z0-9]', '', 'g') = trim(w) THEN 2 ELSE 1 END) AS name
  FROM concept c, unnest(string_to_array(c.synonyms, ',')) w, structure s
  WHERE regexp_replace(lower(s.name), '[^a-z0-9]', '', 'g') = trim(w)
    OR lower(regexp_replace(s.name, '([a-z0-9])([A-Z])', '\1_\2', 'g')) ~ ('(^|[^a-z0-9])' || trim(w) || '([^a-z0-9](info|data|details?))?$')
  GROUP BY 1, 2
), name_hit AS MATERIALIZED (
  SELECT DISTINCT f.id AS field, f.structure, syn.relation, syn.concept FROM f JOIN syn ON f.norm = syn.word
), hit AS (
  -- a field matches by its name ...
  SELECT field, structure, relation, concept, 1 AS how FROM name_hit
  UNION ALL
  -- ... or else because the first words of its description name the meaning. Only where two names fit already: fewer are never suggested
  SELECT DISTINCT f.id, f.structure, syn.relation, syn.concept, 2
  FROM (SELECT concept, structure FROM name_hit GROUP BY 1, 2 HAVING count(DISTINCT relation) >= 2) e
  JOIN f ON f.structure = e.structure
  JOIN syn ON syn.concept = e.concept AND length(syn.word) > 3 AND left(lower(f.description), 90) ~ ('\m' || syn.word || '\M')
  WHERE NOT EXISTS (SELECT 1 FROM name_hit h WHERE h.field = f.id AND h.concept = e.concept)
), best AS (
  -- one relation per concept and field. A name match wins, and a description only counts for a meaning no other field of the structure has by name
  SELECT DISTINCT ON (concept, field) * FROM hit h
  WHERE how = 1 OR NOT EXISTS (SELECT 1 FROM hit n WHERE n.structure = h.structure AND n.relation = h.relation AND n.how = 1)
  ORDER BY concept, field, how, relation
), cand AS (
  SELECT b.concept, b.structure, c.type, coalesce(n.name, 0) AS name, count(DISTINCT b.relation) AS covered, count(DISTINCT b.relation) FILTER (WHERE how = 1) AS by_name,
    (SELECT count(*) FROM concept_relation r WHERE r.concept = b.concept) AS total,
    (SELECT count(*) FROM f WHERE f.structure = b.structure) AS fields
  FROM best b JOIN concept c ON c.id = b.concept LEFT JOIN named n ON n.concept = b.concept AND n.structure = b.structure
  GROUP BY b.concept, b.structure, c.type, n.name
), scored AS (
  -- a value such as an address is recognised by its fields: F-measure of "how much of the concept is covered" and "how much of the structure is about it".
  -- an entity such as a refund has fields that many others have too (amount, status), so its name has to fit as well
  SELECT c.*, CASE WHEN type = 'value' THEN round(200.0 * covered / (total + greatest(fields, covered)))::int
    ELSE round(25.0 * name + 50.0 * covered / total)::int END AS score
  FROM cand c WHERE CASE WHEN type = 'value' THEN by_name >= 3 ELSE name > 0 AND by_name >= 2 END
)
SELECT s.concept || '|' || s.structure AS id, s.concept || '' AS concept, s.structure || '' AS structure, 'close' AS match, 'suggested' AS status, 'rule' AS origin,
  s.score AS score, CASE s.name WHEN 2 THEN 'same name, ' WHEN 1 THEN 'similar name, ' ELSE '' END || s.covered || ' of ' || s.total || ' fields found, ' || s.by_name || ' by name' AS reason
FROM scored s LEFT JOIN structure_match m ON m.id = s.concept || '|' || s.structure
WHERE s.score >= 45 AND coalesce(m.status, 'suggested') = 'suggested'
