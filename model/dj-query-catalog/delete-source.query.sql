-- a source with everything that belongs to it, links and decisions included
WITH k AS (DELETE FROM class WHERE source = ${source} RETURNING id), p AS (DELETE FROM property WHERE class IN (SELECT id FROM class WHERE source = ${source}) RETURNING id),
cl AS (DELETE FROM class_link WHERE class1 IN (SELECT id FROM class WHERE source = ${source}) OR class2 IN (SELECT id FROM class WHERE source = ${source})),
pl AS (DELETE FROM property_link WHERE property1 IN (SELECT id FROM p) OR property2 IN (SELECT id FROM p)),
si AS (DELETE FROM similar_property WHERE property1 IN (SELECT id FROM p) OR property2 IN (SELECT id FROM p)),
pu AS (DELETE FROM publisher x WHERE id = (SELECT publisher FROM source WHERE id = ${source}) AND NOT EXISTS (SELECT 1 FROM source WHERE publisher = x.id AND id <> ${source}))
DELETE FROM source WHERE id = ${source}
