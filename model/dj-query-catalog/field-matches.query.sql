SELECT m.id || '' AS match_id, r.name || '' AS meaning, "field"."id", "structure"."id", "source"."id", m.status || '' AS status, m.reason || '' AS reason, left("field"."description", 160) AS description
FROM field_match m JOIN concept_relation r ON r.id = m.relation JOIN "field" ON "field"."id" = m.field JOIN "structure" ON "structure"."id" = "field"."structure" JOIN "source" ON "source"."id" = "field"."source"
WHERE r.concept = ${concept} ORDER BY (m.reason = 'name'), m.status DESC, r.sort, "field"."id"
