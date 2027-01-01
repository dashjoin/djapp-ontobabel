-- a decision on links between classes. Approving also approves the links between their properties that were found by name; otherwise approved ones between them are open again
WITH l AS (
  UPDATE class_link SET status = ${status}, reviewed_by = nullif(${user}, ''), reviewed_at = CASE WHEN ${user} <> '' THEN now() END
  WHERE id IN (SELECT json_array_elements_text(CAST(${ids} AS json))) RETURNING class1, class2
)
UPDATE property_link p SET status = CASE WHEN ${status} = 'approved' THEN 'approved' ELSE 'suggested' END, reviewed_by = nullif(CASE WHEN ${status} = 'approved' THEN ${user} ELSE '' END, ''), reviewed_at = CASE WHEN ${status} = 'approved' THEN now() END
FROM property a, property b
WHERE a.id = p.property1 AND b.id = p.property2 AND CASE WHEN ${status} = 'approved' THEN p.status = 'suggested' AND p.score >= 75 ELSE p.status = 'approved' END
  AND EXISTS (SELECT 1 FROM l WHERE ((a.class IN (SELECT ancestors(l.class1)) AND b.class IN (SELECT ancestors(l.class2))) OR (a.class IN (SELECT ancestors(l.class2)) AND b.class IN (SELECT ancestors(l.class1)))))
