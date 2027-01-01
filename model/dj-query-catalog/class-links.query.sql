-- all links between classes. joins: approving connects two groups that have approved links already
WITH g AS MATERIALIZED (SELECT id, hub, count(*) OVER (PARTITION BY hub) AS n FROM class_groups('{declared,approved}'))
SELECT l.id || '' AS link, a.id || '' AS id1, a.name || '' AS name1, sa.title || '' AS source1, b.id || '' AS id2, b.name || '' AS name2, sb.title || '' AS source2, l.status || '' AS status, l.score + 0 AS score, l.reason || '' AS reason, l.reviewed_by || '' AS reviewed_by,
  CASE WHEN l.status = 'suggested' AND x.hub <> y.hub THEN 'joins two groups of ' || x.n || ' and ' || y.n || ' classes' END AS joins
FROM class_link l JOIN class a ON a.id = l.class1 JOIN source sa ON sa.id = a.source JOIN class b ON b.id = l.class2 JOIN source sb ON sb.id = b.source LEFT JOIN g x ON x.id = a.id LEFT JOIN g y ON y.id = b.id
ORDER BY l.score DESC NULLS LAST, l.id
