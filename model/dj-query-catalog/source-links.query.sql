-- how many classes of two sources are linked
SELECT sa.id || '' AS source1, sa.title || '' AS title1, sb.id || '' AS source2, sb.title || '' AS title2,
  count(*) FILTER (WHERE l.status = 'approved') AS approved, count(*) FILTER (WHERE l.status = 'declared') AS declared, count(*) FILTER (WHERE l.status = 'suggested') AS suggested
FROM class_link l JOIN class x ON x.id = l.class1 JOIN class y ON y.id = l.class2 JOIN source sa ON sa.id = least(x.source, y.source) JOIN source sb ON sb.id = greatest(x.source, y.source)
WHERE l.status <> 'rejected' GROUP BY sa.id, sa.title, sb.id, sb.title ORDER BY count(*) DESC, sa.title, sb.title
