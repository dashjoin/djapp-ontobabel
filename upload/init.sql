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
-- what a person decided about a suggested concept; suggestions without a decision are computed, not stored
create table if not exists concept_suggestion(id text primary key, status text, concept text, reviewed_by text, reviewed_at timestamp);
create index if not exists field_structure on field(structure);
create index if not exists structure_source on structure(source);
insert into concept(id,name,type,description,synonyms,sort) values('address','Address','value','A place where mail or goods can be delivered.','address,postaladdress',1) on conflict do nothing;
insert into concept_relation(id,concept,name,target,synonyms,sort) values
('address:street','address','street','Text','street,streetaddress,street1,line1,addressline1,thoroughfare',1),
('address:street2','address','street, line 2','Text','street2,line2,addressline2,extendedaddress',2),
('address:city','address','city','Text','city,town,locality,addresslocality,postname',3),
('address:region','address','state or region','Text','state,region,province,stateorprovince,addressregion',4),
('address:postcode','address','postal code','Text','postalcode,postcode,zip,zipcode',5),
('address:country','address','country','Country','country,countrycode,addresscountry',6)
on conflict do nothing;
insert into concept(id,name,type,description,synonyms,sort) values
('refund','Refund','entity','Money that goes back to a customer for an earlier payment.','refund,refunddetail',2),
('dispute','Dispute','entity','An objection to a payment, raised by the cardholder or their bank. Also called a chargeback.','dispute,chargeback',3),
('payout','Payout','entity','Money that a payment provider sends to the business itself, to its own bank account or card. Not to be confused with PayPal Payouts, which pay other people.','payout',4)
on conflict do nothing;
insert into concept_relation(id,concept,name,target,synonyms,sort) values
('refund:amount','refund','amount','Money','amount,refundamount',1),
('refund:currency','refund','currency','Text','currency,currencycode',2),
('refund:status','refund','status','Text','status,refundstatus',3),
('refund:reason','refund','reason','Text','reason,refundreason',4),
('refund:payment','refund','refunded payment','Payment','charge,paymentintent,captureid,paymentid',5),
('refund:created','refund','date','Date','created,createdat,createtime,refunddate',6),
('dispute:amount','dispute','disputed amount','Money','amount,disputeamount,disputedamount',1),
('dispute:currency','dispute','currency','Text','currency,currencycode',2),
('dispute:status','dispute','status','Text','status,disputestatus',3),
('dispute:reason','dispute','reason','Text','reason,disputereason,reasoncode',4),
('dispute:payment','dispute','disputed payment','Payment','charge,paymentintent,transaction,disputedtransactions',5),
('dispute:evidence','dispute','evidence','Text','evidence,evidences',6),
('dispute:created','dispute','date opened','Date','created,createdat,createtime',7),
('payout:amount','payout','amount','Money','amount,payoutamount',1),
('payout:currency','payout','currency','Text','currency,currencycode',2),
('payout:status','payout','status','Text','status,payoutstatus',3),
('payout:destination','payout','destination','Text','destination,recipient,receiver',4),
('payout:arrival','payout','arrival date','Date','arrivaldate,estimatedarrivaldate',5),
('payout:method','payout','method','Text','method,payoutmethod',6),
('payout:created','payout','date created','Date','created,createdat,createtime',7),
('payout:failure','payout','failure reason','Text','failuremessage,failurecode,failurereason',8)
on conflict do nothing;
