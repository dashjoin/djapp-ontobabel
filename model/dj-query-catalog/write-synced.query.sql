-- notes the entries that are the same in the database and in the files. Those that were checked and are no longer the same are forgotten
WITH r AS (SELECT id, line FROM json_to_recordset(CAST(${rows} AS json)) AS x(id text, line text)),
gone AS (DELETE FROM synced WHERE id IN (SELECT json_array_elements_text(CAST(${checked} AS json))) AND id NOT IN (SELECT id FROM r))
INSERT INTO synced(id, line) SELECT id, line FROM r ON CONFLICT (id) DO UPDATE SET line = excluded.line
