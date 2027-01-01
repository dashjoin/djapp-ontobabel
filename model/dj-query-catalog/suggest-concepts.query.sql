-- structures with the same name at two or more publishers: candidates for a concept. Nothing here knows which concepts exist, except the last join
WITH words AS (
  SELECT s.id, s.source, o.publisher,
    string_to_array(trim(both ' ' from regexp_replace(lower(regexp_replace(s.name, '([a-z0-9])([A-Z])', '\1 \2', 'g')), '[^a-z]+', ' ', 'g')), ' ') AS w
  FROM structure s JOIN source o ON o.id = s.source
  -- structures with one field or none are values, lists and wrappers
  WHERE s.seen_at >= o.loaded_at AND s.field_count >= 2
), named AS (
  -- the name without endings that say nothing, in the singular
  SELECT id, source, publisher, regexp_replace(array_to_string(
    CASE WHEN array_length(w, 1) > 1 AND w[array_length(w, 1)] IN ('info', 'data', 'detail', 'details', 'list', 'request', 'response', 'object', 'resource')
      THEN w[1:array_length(w, 1) - 1] ELSE w END, ' '), '([^su])s$', '\1') AS name
  FROM words
), candidate AS (
  SELECT name, count(DISTINCT publisher) AS publishers, count(DISTINCT source) AS sources, count(*) AS structures
  FROM named
  -- technical structures that every API has
  WHERE name NOT IN ('', 'error', 'link', 'link description', 'patch', 'metadata')
  GROUP BY name HAVING count(DISTINCT publisher) >= 2
), shared AS (
  -- field names that two or more publishers use for it, without the technical ones
  SELECT name, norm, min(path) AS path, count(DISTINCT publisher) AS publishers
  FROM (SELECT n.name, n.publisher, f.path, regexp_replace(lower(f.path), '[^a-z0-9]', '', 'g') AS norm
    FROM named n JOIN candidate c ON c.name = n.name JOIN field f ON f.structure = n.id WHERE f.path NOT LIKE '%.%') x
  WHERE norm NOT IN ('id', 'object', 'links', 'metadata', 'livemode', 'type')
  GROUP BY name, norm HAVING count(DISTINCT publisher) >= 2
), fields AS (
  SELECT name, count(*) AS shared, string_agg(path, ', ' ORDER BY publishers DESC, path) AS shared_fields FROM shared GROUP BY name
), example AS (
  -- the largest structure of each publisher, with the first sentence of its description
  SELECT DISTINCT ON (n.name, n.publisher) n.name AS candidate, p.name AS title, s.id, s.name, s.field_count,
    left(trim(substring(regexp_replace(regexp_replace(coalesce(s.description, ''), '<[^>]+>|\[|\]\([^)]*\)', '', 'g'), '\s+', ' ', 'g') from '^.*?(?:\.(?= [A-Z]|$)|$)')), 200) AS text
  FROM named n JOIN structure s ON s.id = n.id JOIN publisher p ON p.id = n.publisher
  ORDER BY n.name, n.publisher, s.field_count DESC, s.id
)
SELECT c.name || '' AS name, coalesce(d.status, CASE WHEN k.id IS NULL THEN 'suggested' ELSE 'on the map' END) AS status, k.id || '' AS concept,
  c.publishers + 0 AS publishers, c.sources + 0 AS sources, c.structures + 0 AS structures, coalesce(f.shared, 0) AS shared, f.shared_fields || '' AS shared_fields,
  (SELECT string_agg(e.title || chr(9) || e.id || chr(9) || e.name, chr(10) ORDER BY e.title) FROM example e WHERE e.candidate = c.name) AS examples,
  (SELECT e.text || ' (' || e.title || ')' FROM example e WHERE e.candidate = c.name AND e.text <> '' ORDER BY e.field_count DESC LIMIT 1) AS description
FROM candidate c LEFT JOIN fields f ON f.name = c.name LEFT JOIN concept_suggestion d ON d.id = c.name
LEFT JOIN concept k ON replace(c.name, ' ', '') = ANY (string_to_array(replace(k.synonyms, ' ', ''), ','))
ORDER BY c.publishers DESC, coalesce(f.shared, 0) DESC, c.structures DESC, c.name
