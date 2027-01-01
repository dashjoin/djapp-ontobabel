-- the entries that were the same in the database and in the files after the last save or restore
SELECT s.id || '' AS id, s.line || '' AS line FROM synced s ORDER BY s.id
