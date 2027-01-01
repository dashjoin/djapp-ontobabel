-- suggestions are computed anew, decisions stay
WITH c AS (DELETE FROM class_link WHERE status = 'suggested') DELETE FROM property_link WHERE status = 'suggested'
