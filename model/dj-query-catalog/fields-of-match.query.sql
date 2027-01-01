SELECT fm.id || '' AS match_id FROM structure_match m JOIN field f ON f.structure = m.structure JOIN field_match fm ON fm.field = f.id JOIN concept_relation r ON r.id = fm.relation AND r.concept = m.concept
WHERE m.id = ${match} AND fm.status = 'suggested'
