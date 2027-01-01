-- last, links between properties whose descriptions mean the same according to the language model, see find-similar. At least one of the two has no link yet.
-- The score stays below that of every rule, and below 75, so that approving two classes never approves these links
WITH RECURSIVE edge AS MATERIALIZED (
  SELECT property1 AS a, property2 AS b FROM property_link WHERE status <> 'rejected' UNION SELECT property2, property1 FROM property_link WHERE status <> 'rejected'
), reach(a, b) AS (SELECT a, a FROM edge UNION SELECT r.a, e.b FROM reach r JOIN edge e ON e.a = r.b
), hub AS MATERIALIZED (SELECT * FROM class_groups('{suggested,declared,approved}')
), pair AS MATERIALIZED (
  SELECT x.id AS a, y.id AS b, x.class AS ca, y.class AS cb, l.similarity FROM similar_property l JOIN property x ON x.id = l.property1 JOIN property y ON y.id = l.property2 JOIN hub g ON g.id = x.class JOIN hub h ON h.id = y.class AND h.hub = g.hub
  WHERE NOT EXISTS (SELECT 1 FROM property_link k WHERE k.id = l.id) AND (x.id NOT IN (SELECT a FROM edge) OR y.id NOT IN (SELECT a FROM edge))
    -- a class has just one property for the same thing, so a partner that is linked to another one of them already is no good
    AND NOT EXISTS (SELECT 1 FROM reach r JOIN property o ON o.id = r.b WHERE r.a = x.id AND o.class = y.class) AND NOT EXISTS (SELECT 1 FROM reach r JOIN property o ON o.id = r.b WHERE r.a = y.id AND o.class = x.class)
), side AS (SELECT a, b, similarity FROM pair UNION ALL SELECT b, a, similarity FROM pair
), best AS (SELECT DISTINCT ON (a) a, b, similarity FROM side ORDER BY a, similarity DESC, b
)
-- both are the best partner of each other
INSERT INTO property_link(id, property1, property2, status, score, reason)
SELECT least(x.a, x.b) || ' = ' || greatest(x.a, x.b), least(x.a, x.b), greatest(x.a, x.b), 'suggested', round(x.similarity * 44), 'similar description (' || to_char(x.similarity * 100, 'FM990') || '%)'
FROM best x JOIN best y ON y.a = x.b AND y.b = x.a WHERE x.a < x.b
ON CONFLICT DO NOTHING
