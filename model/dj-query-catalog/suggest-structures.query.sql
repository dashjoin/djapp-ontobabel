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
  FROM (
    SELECT concept, structure, relation, how FROM best
    -- a part needs no fields, its exact name is enough
    UNION ALL SELECT n.concept, n.structure, NULL, NULL FROM named n JOIN concept c ON c.id = n.concept AND c.type = 'part' WHERE n.name = 2
  ) b JOIN concept c ON c.id = b.concept LEFT JOIN named n ON n.concept = b.concept AND n.structure = b.structure
  GROUP BY b.concept, b.structure, c.type, n.name
), part AS MATERIALIZED (
  SELECT n.concept, n.structure, c.name, c.sort FROM named n JOIN concept c ON c.id = n.concept AND c.type = 'part' WHERE n.name = 2
), next_to AS (
  -- structures are neighbours if one is a subclass of the other or has a field of its type, or if both have the same parent class
  SELECT l.structure AS a, l.target AS b FROM structure_link l JOIN part p ON p.structure = l.structure
  UNION SELECT l.target, l.structure FROM structure_link l JOIN part p ON p.structure = l.target
  UNION SELECT l.structure, k.structure FROM structure_link l JOIN part p ON p.structure = l.structure JOIN structure_link k ON k.target = l.target
  UNION SELECT f.structure, t.target FROM field f JOIN part p ON p.structure = f.structure JOIN field_target t ON t.field = f.id
  UNION SELECT t.target, f.structure FROM field_target t JOIN part p ON p.structure = t.target JOIN field f ON f.id = t.field
), position AS (
  -- the other parts next to a part: a storey next to a building and a room is more likely a floor than one on its own
  SELECT p.concept, p.structure, count(DISTINCT q.concept) AS parts, string_agg(DISTINCT lower(q.name), ', ') AS names
  FROM part p JOIN next_to x ON x.a = p.structure JOIN part q ON q.structure = x.b AND q.concept <> p.concept GROUP BY 1, 2
), scored AS (
  -- a value such as an address is recognised by its fields: F-measure of "how much of the concept is covered" and "how much of the structure is about it".
  -- an entity such as a refund has fields that many others have too (amount, status), so its name has to fit as well
  SELECT c.*, p.names, CASE WHEN type = 'part' THEN 50 + 10 * least(coalesce(p.parts, 0), 5)::int WHEN type = 'value' THEN round(200.0 * covered / (total + greatest(fields, covered)))::int
    ELSE round(25.0 * name + 50.0 * covered / total)::int END AS score
  FROM cand c LEFT JOIN position p ON p.concept = c.concept AND p.structure = c.structure WHERE CASE type WHEN 'value' THEN by_name >= 3 WHEN 'part' THEN name = 2 ELSE name > 0 AND by_name >= 2 END
)
SELECT s.concept || '|' || s.structure AS id, s.concept || '' AS concept, s.structure || '' AS structure, 'close' AS match, 'suggested' AS status, 'rule' AS origin,
  s.score AS score, CASE WHEN s.type = 'part' THEN 'same name' || coalesce(', next to ' || s.names, ', no other parts next to it')
    ELSE CASE s.name WHEN 2 THEN 'same name, ' WHEN 1 THEN 'similar name, ' ELSE '' END || s.covered || ' of ' || s.total || ' fields found, ' || s.by_name || ' by name' END
    || CASE WHEN t.deprecated THEN '. Deprecated by its publisher' ELSE '' END AS reason
FROM scored s JOIN structure t ON t.id = s.structure LEFT JOIN structure_match m ON m.id = s.concept || '|' || s.structure
WHERE s.score >= 45 AND coalesce(m.status, 'suggested') = 'suggested'
