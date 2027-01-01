SELECT m.id || '' AS match_id, "structure"."id", "source"."id", m.status || '' AS status, m.score + 0 AS score, m.reason || '' AS reason, m.reviewed_by || '' AS reviewed_by
FROM structure_match m JOIN "structure" ON "structure"."id" = m.structure JOIN "source" ON "source"."id" = "structure"."source"
WHERE m.concept = ${concept} ORDER BY m.status, m.score DESC, "structure"."id"
