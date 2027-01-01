create table if not exists publisher(id text primary key, name text not null, website text);
create table if not exists source(id text primary key, publisher text, title text, format text, url text, namespace text, version text, license text, loaded_at timestamp);
-- same_as: the IRIs that the file itself declares to mean the same, separated by spaces. They become links once their source is loaded
-- parents and targets hold class ids, separated by spaces. key is the name in the form that is compared, see words and property_key
create table if not exists class(id text primary key, source text, name text, iri text, description text, parents text, deprecated boolean, key text, same_as text);
alter table class add column if not exists same_as text;
create table if not exists property(id text primary key, class text, name text, iri text, type text, targets text, required boolean, description text, key text, same_as text);
alter table property add column if not exists same_as text;
-- "same as" between two classes or two properties. It has no direction, so the smaller id always comes first. status: suggested, approved, rejected, or declared: a file says so
create table if not exists class_link(id text primary key, class1 text, class2 text, status text, score integer, reason text, reviewed_by text, reviewed_at timestamp);
create table if not exists property_link(id text primary key, property1 text, property2 text, status text, score integer, reason text, reviewed_by text, reviewed_at timestamp);
-- http or https, with or without www: it is the same IRI
create or replace function iri_key(iri text) returns text language sql immutable as 'select regexp_replace(iri, ''^https?://(www\.)?'', '''')';
create index if not exists class_source on class(source);
create index if not exists property_class on property(class);
create index if not exists class_link_1 on class_link(class1);
create index if not exists class_link_2 on class_link(class2);
create index if not exists property_link_1 on property_link(property1);
create index if not exists property_link_2 on property_link(property2);
-- the words of a name in the singular: PostalAddress, postal_address and postal-addresses are all {postal,address}
create or replace function words(name text) returns text[] language sql immutable as 'select string_to_array(trim(regexp_replace(regexp_replace(lower(regexp_replace(regexp_replace(name, ''([a-z0-9])([A-Z])'', ''\1 \2'', ''g''), ''([A-Z]+)([A-Z][a-z])'', ''\1 \2'', ''g'')), ''[^a-z0-9]+'', '' '', ''g''), ''(\w\w[^su\W])s\M'', ''\1'', ''g'')), '' '')';
-- a property name without the words of its class: addressCountry of a PostalAddress is its country. But its postalCode is not just a code
create or replace function property_key(name text, class_key text) returns text language sql immutable as 'select case when short is null or short in (''code'', ''number'', ''name'', ''date'', ''type'', ''id'', ''status'', ''method'') then long else short end from (select string_agg(x, '''' order by o) filter (where x <> all (string_to_array(class_key, '' '')) and x not in (''has'', ''is'')) as short, string_agg(x, '''' order by o) as long from unnest(words(name)) with ordinality u(x, o)) k';
-- what a description is about: "The postal code of ..." gives postalcode, and "A city, town, or village.", "The city or town of ..." or "(e.g. city or town)" each word of that list
create or replace function described(description text) returns text[] language sql immutable as 'select array_append(array_remove(array_remove(words(concat_ws('' '', substring(d from ''^\w+(?:, (?:or |and )?\w+){2,}''), substring(d from ''^\w+ or \w+(?= of\M|[.,;(]|$)''), substring(d from ''^[^.]*\(e\.g\.,? (\w+(?:(?:,| or|, or) \w+)*)\)''))), ''or''), ''and''), array_to_string(words(substring(d from ''^(.*?)(?:\s+(?:of|in|for|that|which|associated|where|to|is|are|as|on|at|with|this|from|when|by)\M|[.,;:(]|$)'')), '''')) from (select regexp_replace(left(description, 150), ''^\W*(?:(?:an?|the)\s+)?'', '''', ''i'') as d) t';
-- a class with everything it inherits from
create or replace function ancestors(class_id text) returns setof text language sql stable as 'with recursive a(id) as (select class_id union select p from a join class k on k.id = a.id, unnest(string_to_array(k.parents, '' '')) p) select id from a';
-- linked classes form groups. The hub is the one with the most links, and gives the group its name
create or replace function class_groups(statuses text[]) returns table(id text, hub text) language sql stable as '
with recursive e as (select class1 a, class2 b from class_link where status = any (statuses) union all select class2, class1 from class_link where status = any (statuses)),
r(id, x) as (select distinct a, a from e union select r.id, e.b from r join e on e.a = r.x),
g as (select r.id, min(x) as grp from r group by r.id),
d as (select g.id, grp, count(*) as n from g join e on e.a = g.id group by 1, 2),
s as (select k.source, sum(n) as n from d join class k on k.id = d.id group by 1)
select d.id, first_value(d.id) over (partition by grp order by d.n desc, coalesce(s.n, 0) desc, d.id) from d left join class k on k.id = d.id left join s on s.source = k.source';
-- what was the same in the database and in the files after the last save or restore, see compare-decisions
create table if not exists synced(id text primary key, line text);
-- descriptions as vectors of a language model, by the hash of their text, and the pairs of properties whose descriptions are alike. Both can be computed again at any time, see find-similar
create table if not exists embedding(key text primary key, vector real[], bits bit varying);
create table if not exists similar_property(id text primary key, property1 text, property2 text, similarity real);
-- what the model gets to read of a property
create or replace function property_text(name text, description text) returns text language sql immutable as 'select name || '': '' || left(description, 500)';
create or replace function dot(a real[], b real[]) returns real language sql immutable as 'select sum(x * y)::real from unnest(a, b) u(x, y)';
-- the properties whose descriptions are compared: those of linked classes, with a description that says something
create or replace function comparable_properties() returns table(hub text, publisher text, id text, name text, description text) language sql stable as '
select g.hub, s.publisher, p.id, p.name, p.description from class_groups(''{suggested,declared,approved}'') g join class k on k.id = g.id join source s on s.id = k.source join property p on p.class = g.id
where length(p.description) > 20 and p.name not like ''%.%'' and p.key not in (''id'', ''object'', ''link'', ''metadata'', ''livemode'', ''type'', ''deleted'')';
