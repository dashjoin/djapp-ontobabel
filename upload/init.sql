create table if not exists publisher(id text primary key, name text not null, website text);
create table if not exists source(id text primary key, publisher text, format text, standing text, title text, version text, url text, license text, loaded_at timestamp);
create table if not exists structure(id text primary key, source text, name text, kind text, iri text, description text, field_count integer, seen_at timestamp);
create table if not exists structure_link(id text primary key, structure text, target text, kind text, seen_at timestamp);
create table if not exists field(id text primary key, source text, structure text, path text, iri text, type text, format text, required boolean, description text, seen_at timestamp);
create table if not exists field_target(id text primary key, field text, target text, seen_at timestamp);
create table if not exists concept(id text primary key, name text not null, type text, description text, synonyms text, sort integer);
create table if not exists concept_relation(id text primary key, concept text, name text not null, target text, synonyms text, sort integer);
create table if not exists structure_match(id text primary key, concept text, structure text, match text, context text, status text, origin text, score integer, reason text, reviewed_by text, reviewed_at timestamp);
create table if not exists field_match(id text primary key, relation text, field text, match text, note text, status text, origin text, score integer, reason text, reviewed_by text, reviewed_at timestamp);
create index if not exists field_structure on field(structure);
create index if not exists structure_source on structure(source);
insert into concept(id,name,type,description,synonyms,sort) values('address','Address','entity','A place where mail or goods can be delivered.','address,postaladdress',1) on conflict do nothing;
insert into concept_relation(id,concept,name,target,synonyms,sort) values
('address:street','address','street','Text','street,streetaddress,street1,line1,addressline1,thoroughfare',1),
('address:street2','address','street, line 2','Text','street2,line2,addressline2,extendedaddress',2),
('address:city','address','city','Text','city,town,locality,addresslocality,postname',3),
('address:region','address','state or region','Text','state,region,province,stateorprovince,addressregion',4),
('address:postcode','address','postal code','Text','postalcode,postcode,zip,zipcode',5),
('address:country','address','country','Country','country,countrycode,addresscountry',6)
on conflict do nothing;
