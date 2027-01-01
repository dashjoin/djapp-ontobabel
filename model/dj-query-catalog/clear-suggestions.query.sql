-- suggestions and declared links are computed anew, decisions stay
WITH c AS (DELETE FROM class_link WHERE status IN ('suggested', 'declared')) DELETE FROM property_link WHERE status IN ('suggested', 'declared')
