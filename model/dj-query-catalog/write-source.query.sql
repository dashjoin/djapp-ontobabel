-- replaces a source and all its classes and properties in one step. Title, publisher and license that a person has set stay
WITH p AS (
  INSERT INTO publisher(id, name, website) SELECT id, name, website FROM json_populate_record(NULL::publisher, CAST(${publisher} AS json)) ON CONFLICT (id) DO NOTHING
), s AS (
  INSERT INTO source SELECT id, publisher, title, format, url, namespace, version, license, now() FROM json_populate_record(NULL::source, CAST(${source} AS json))
  ON CONFLICT (id) DO UPDATE SET format = excluded.format, version = excluded.version, loaded_at = excluded.loaded_at, title = coalesce(source.title, excluded.title),
    publisher = coalesce(source.publisher, excluded.publisher), license = coalesce(source.license, excluded.license), namespace = coalesce(source.namespace, excluded.namespace)
  RETURNING id
), c AS (
  SELECT DISTINCT ON (r.id) r.id, r.name, r.iri, r.description, r.parents, r.deprecated, r.same_as,
    -- words that say nothing at the end of a name don't count
    array_to_string(CASE WHEN cardinality(w) > 1 AND w[cardinality(w)] IN ('info', 'data', 'detail', 'request', 'response', 'object', 'resource') THEN w[1:cardinality(w) - 1] ELSE w END, ' ') AS key
  FROM json_populate_recordset(NULL::class, CAST(${classes} AS json)) r, words(r.name) w
), f AS (
  SELECT DISTINCT ON (r.id) r.* FROM json_populate_recordset(NULL::property, CAST(${properties} AS json)) r
), c_gone AS (
  DELETE FROM class WHERE source IN (SELECT id FROM s) AND id NOT IN (SELECT id FROM c)
), f_gone AS (
  DELETE FROM property p USING class k WHERE k.id = p.class AND k.source IN (SELECT id FROM s) AND NOT EXISTS (SELECT 1 FROM f WHERE f.id = p.id)
), c_new AS (
  INSERT INTO class SELECT c.id, s.id, c.name, c.iri, c.description, nullif(c.parents, ''), c.deprecated, c.key, nullif(c.same_as, '') FROM c, s
  ON CONFLICT (id) DO UPDATE SET name = excluded.name, iri = excluded.iri, description = excluded.description, parents = excluded.parents, deprecated = excluded.deprecated, key = excluded.key, same_as = excluded.same_as
)
INSERT INTO property SELECT f.id, f.class, f.name, f.iri, f.type, nullif(f.targets, ''), f.required, f.description, property_key(f.name, c.key), nullif(f.same_as, '') FROM f JOIN c ON c.id = f.class
ON CONFLICT (id) DO UPDATE SET name = excluded.name, iri = excluded.iri, type = excluded.type, targets = excluded.targets, required = excluded.required, description = excluded.description, key = excluded.key, same_as = excluded.same_as