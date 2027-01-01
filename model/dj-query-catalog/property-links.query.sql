-- all links between properties. ready: approved links connect their classes
WITH g AS MATERIALIZED (SELECT * FROM class_groups('{declared,approved}'))
SELECT l.id || '' AS link, a.id || '' AS id1, ca.name || '.' || a.name AS name1, sa.title || '' AS source1, b.id || '' AS id2, cb.name || '.' || b.name AS name2, sb.title || '' AS source2, l.status || '' AS status, l.score + 0 AS score, l.reason || '' AS reason, l.reviewed_by || '' AS reviewed_by,
  EXISTS (SELECT 1 FROM g x JOIN g y ON y.hub = x.hub WHERE x.id = ca.id AND y.id = cb.id) OR EXISTS (SELECT 1 FROM class_link c WHERE c.status IN ('approved', 'declared') AND ((ca.id IN (SELECT ancestors(c.class1)) AND cb.id IN (SELECT ancestors(c.class2))) OR (ca.id IN (SELECT ancestors(c.class2)) AND cb.id IN (SELECT ancestors(c.class1))))) AS ready
FROM property_link l JOIN property a ON a.id = l.property1 JOIN class ca ON ca.id = a.class JOIN source sa ON sa.id = ca.source JOIN property b ON b.id = l.property2 JOIN class cb ON cb.id = b.class JOIN source sb ON sb.id = cb.source
ORDER BY l.score DESC NULLS LAST, l.id
