# OntoBabel

**One domain, many languages.**

![Overview: schema.org says addressLocality, PayPal admin_area_2 and Stripe city, and all mean the city of an address, so they are linked directly. Stripe and PayPal both say payout, but mean different things. You add web addresses, OntoBabel suggests links, people review them, and everyone can look up what something is called elsewhere.](docs/images/overview.svg)

Every system already has an ontology: an API and an OWL file each describe what an "address" or a "refund" is. OntoBabel reads these models as they are and links them **directly to each other**. It adds no vocabulary of its own, and nobody has to give up their model.

OntoBabel is a showcase for the [Dashjoin](https://dashjoin.github.io/platform/latest/) low-code platform. It is not an ontology editor, schema registry or validator.

**Status:** proof of concept with 33 sources about payments, accounting, people, health, buildings, devices, data catalogs and software development. The idea and the open questions are in the [design](docs/ontobabel-design.md).

## What it shows

| Stripe | Also called |
|---|---|
| `line1` | `address_line_1` (PayPal), `addressLine1` (RealEstateCore) |
| `city` | `admin_area_2` (PayPal), `addressLocality` (schema.org), `locality` (vCard) |
| `state` | `addressRegion` (schema.org), `region` (vCard, RealEstateCore) |

- **Groups**: classes that mean the same, named after the class with the most links
- **Network**: which sources are connected, and how strongly. Hubs such as schema.org and Stripe show up by themselves
- **Class pages**: one row per property with all its other names, and a side-by-side comparison with classes you choose
- **Review**: suggested links to approve or reject

The app suggests links, and a person decides, because names mislead: a Stripe payout goes to the business itself, while PayPal Payouts pay other people.

## What you enter

1. **Web addresses** of APIs and ontologies
2. **Decisions** on suggested links, and links you add by hand

Everything else comes from the published files.

## Sources

| Source | Format | License |
|---|---|---|
| [Stripe API](https://github.com/stripe/openapi) | OpenAPI | MIT |
| [PayPal APIs](https://github.com/paypal/paypal-rest-api-specifications): Orders, Payments, Invoicing, Catalog Products, Disputes, Payouts | OpenAPI | Apache-2.0 |
| [Adyen APIs](https://github.com/Adyen/adyen-openapi): Checkout, Legal Entity Management, Disputes, Transfers | OpenAPI | MIT |
| [Square API](https://github.com/square/connect-api-specification) | OpenAPI | Apache-2.0 |
| [Xero Accounting API](https://github.com/XeroAPI/Xero-OpenAPI) | OpenAPI | MIT |
| [HL7 FHIR R4](https://hl7.org/fhir/R4/), health data | JSON Schema | CC0 |
| [Jira Cloud API](https://developer.atlassian.com/cloud/jira/platform/rest/v3/) | OpenAPI | Apache-2.0 |
| [Asana API](https://github.com/Asana/openapi) | OpenAPI | Apache-2.0 |
| [Twilio API](https://github.com/twilio/twilio-oai) | OpenAPI | Apache-2.0 |
| [Slack Web API](https://github.com/slackapi/slack-api-specs), archived by Slack in 2021 | OpenAPI | MIT |
| [GitHub REST API](https://github.com/github/rest-api-description) | OpenAPI | MIT |
| Four LoRaWAN sensors of Adeunis, ELSYS, MClimate and Milesight, described by [Eclipse Thingweb](https://github.com/eclipse-thingweb/td-tools/tree/main/python/lorawan/examples) | W3C Thing Description | EPL-2.0 or W3C-20150513 |
| [schema.org](https://schema.org/docs/developers.html) | RDF (JSON-LD) | see the [schema.org terms](https://schema.org/docs/terms.html) |
| [GS1 Web Vocabulary](https://ref.gs1.org/voc/) | RDF (JSON-LD) | see [GS1](https://ref.gs1.org/voc/) |
| [DCAT](https://www.w3.org/TR/vocab-dcat-3/), W3C's vocabulary for data catalogs | RDF (JSON-LD) | CC BY 4.0 |
| [W3C vCard](https://www.w3.org/TR/vcard-rdf/) | RDF (JSON-LD) | see [W3C copyright](https://www.w3.org/copyright/) |
| EU Core Vocabularies: [Person](https://github.com/SEMICeu/Core-Person-Vocabulary), [Business](https://github.com/SEMICeu/Core-Business-Vocabulary), [Location](https://github.com/SEMICeu/Core-Location-Vocabulary), © European Union | SHACL (JSON-LD) | CC BY 4.0 |
| [BOT](https://w3c-lbd-cg.github.io/bot/), the Building Topology Ontology | RDF (JSON-LD) | CC BY 1.0 |
| [Brick](https://brickschema.org) | RDF (JSON-LD) | BSD-3-Clause |
| [RealEstateCore](https://www.realestatecore.io), read from the Brick file | RDF (JSON-LD) | BSD-3-Clause |

Brick has deprecated its own classes for locations, such as Building and Floor, and refers to RealEstateCore instead. OntoBabel loads both and marks the deprecated ones.

The files are downloaded when you load the data and are not part of this repository. OntoBabel is not affiliated with these publishers.

## Setup

You need Docker, a Dashjoin platform and internet access. The app was built with a development build of the platform (the version with the new UI) and PostgreSQL 19. These steps were also tested from scratch with the platform's Docker build 7.2.62-newui. Other versions are untested.

### 1. Start an empty database

Choose a password and start Postgres:

```bash
docker run -d --name ontobabel -p 5432:5432 -e POSTGRES_PASSWORD=<database password> postgres
```

> **Use a database of its own.** The app creates its tables in the database it connects to, each time it starts.

### 2. Configure and start the platform

Set these environment variables for the platform, then start it:

| Variable | Value |
|---|---|
| `DASHJOIN_HOME` | path of this folder |
| `DASHJOIN_DATABASE_POSTGRES_PASSWORD` | the database password from step 1 |
| `DASHJOIN_DATABASE_POSTGRES_URL` | only if the database is not at `jdbc:postgresql://localhost:5432/postgres`, e.g. when the platform runs in Docker |
| `DJ_ADMIN_PASS` | password of the first user, `admin`. Only used if this folder has no `djusers.properties` yet |

The [Dashjoin installation guide](https://dashjoin.github.io/platform/latest/installation/) describes the ways to run the platform. On the first start, the app creates its tables.

### 3. Create `.env`

The commands below read the connection from a file `.env` in this folder. Git ignores it.

```bash
DASHJOIN_BASE_URL=http://localhost:8080
DASHJOIN_USER=admin
DASHJOIN_PASSWORD=<password of admin>
```

### 4. Load the data

The sources and the decisions on links are saved in this repository. Restore them, which also downloads the sources and looks for links. This takes about 20 seconds:

```bash
set -a; . ./.env; set +a
curl --fail-with-body -sS -u "$DASHJOIN_USER:$DASHJOIN_PASSWORD" -H 'Content-Type: application/json' \
  -d "{\"expression\": \"\$call('restore-decisions')\"}" "$DASHJOIN_BASE_URL/rest/expression"
```

Open <http://localhost:8080/page/Groups>. A **?** marks names that come from links nobody has approved yet.

## Who can do what

People sign in with a local user or with Google. Google sign-in uses the Dashjoin cloud's login service.

| Role | Rights |
|---|---|
| `authenticated` | Read everything. The entry `@EVERYONE` in `model/tenantusers` gives this role to everyone who signs in, so **anyone with a Google account who can reach the app can read its data** |
| `admin` | Also add sources, review links and save |

To make someone an admin, add a tenant user with their email address as ID, `active` set and the role `admin`.

## Adding a source

Open **Sources**, enter the web address of the file and click **Add** (role `admin`). Title, publisher, version and license come from the file where it states them; correct them on the source's page if needed. **Load again** fetches a newer version and keeps all decisions. **Remove** also deletes the decisions on its links.

| Format | What is read |
|---|---|
| OpenAPI, JSON Schema | Named schemas and their properties, as JSON or YAML. Nested objects become dotted names |
| RDFS, OWL, SHACL | Classes and properties, as JSON-LD. A file with several ontologies becomes several sources |
| W3C Thing Descriptions and Thing Models | The thing as a class, with its properties, actions and events. If the file names the manufacturer (`schema:manufacturer`), that is the publisher |
| SHACL application profiles | The classes a profile describes and their properties, as JSON-LD, e.g. the EU Core Vocabularies |

An ontology needs to say which class a property belongs to, with a domain, schema.org's `domainIncludes`, an OWL restriction or a SHACL property shape. Properties without a class are not loaded. In vCard that applies to most of them, such as `hasEmail`; its Address is complete.

## Reviewing links

Open **Review** or a class page, select rows and click a button (role `admin`).

| Button | Meaning |
|---|---|
| **Approve** | They mean the same. For classes, this also approves their properties with the same name; the others stay open for review |
| **Reject** | They don't. Also works for declared links. The next best partner is suggested, if there is one |
| **Take back** | Undoes either one. For classes, links between their properties are open again, too |

"Same as" passes along: if A is the same as B and B the same as C, all three are one group. So one wrong link can join two groups. The column **effect** warns if an approval would join two groups that have approved links already.

If a link is missing, add it by hand at the end of a class page.

## Sharing sources and links

People work in the database. Git holds what they decided, in files:

| File | Content |
|---|---|
| `model/source/stripe.json` | One source: its address, publisher, title, license and the version last loaded |
| `model/publisher/stripe.json` | One publisher. Optional: without it, the name comes from the source's file |
| `model/links/square--stripe.sssom.tsv` | The decisions on links between two sources, one per line. The small `.json` file next to it makes it known to the app |

Suggested and declared links are not saved, because the app finds them again.

The page **Backup** (role `admin`) moves entries between the database and the files. **Saving is not automatic:** save after reviewing, then commit the files.

| Button | Meaning |
|---|---|
| **Save** | Writes what changed. Refuses if the files have entries that the database lacks, so that a new setup can't erase them |
| **Restore** | Brings the files into the database and loads new sources. For sources and publishers the files count, so save your own changes first. If both have a decision on the same link, the newer one counts, and on the same day the one in the database. A decision you took back after saving comes back |
| **Save and remove** | Also removes saved entries that are no longer in the database, e.g. after you removed a source |

After pulling, click **Restore**.

### The link tables

They use [SSSOM](https://mapping-commons.github.io/sssom/), an open format for mappings. The columns are separated by tabs:

| Column | Value |
|---|---|
| `subject_id`, `object_id` | the two classes or properties, e.g. `square:Address` and `stripe:address`. Their order doesn't matter |
| `predicate_id` | always `skos:exactMatch` |
| `predicate_modifier` | empty for the same, `Not` for a rejected link |
| `mapping_justification` | `semapv:ManualMappingCuration`: a person decided |
| `author_label` | who decided, without the domain of an email address |
| `subject_type` | `rdfs class` or `rdf property` |
| `mapping_date` | the day, e.g. `2027-01-31` |
| `comment` | why, optional |

To add a source by hand, create `model/source/<id>.json` with `ID` and `url`. The app shows the id of a source in front of its classes, such as `stripe:`. To be sure to get the right one, add the source in the app and save.

To add the first link between two sources by hand, also create the `.json` file, with the ids of both sources in alphabetical order:

```json
{
    "ID": "square--stripe",
    "string-pointer": "sssom.tsv"
}
```

### Checks on pull requests

GitHub checks every pull request ([check.yml](.github/workflows/check.yml)). It needs no platform: the script in `check` reads the sources with the app's own readers. The result is on the summary page of the run, and mistakes also show up at their lines.

| Checked | Blocks if |
|---|---|
| **Source** | its file is invalid, its address doesn't load or is there already, it has no classes, or a new source states no license |
| **Link** | a class or property doesn't exist, the line is in the wrong file, repeats or contradicts another one, has no author or contains an email address |
| **All links together** | two things are marked as different, but other links make them the same |

It also shows the **effect on the groups**: "joins 2 groups into one of 21 classes" deserves a close look, because "same as" passes along. Problems that were there before are listed as notes and don't block.

To run it yourself, with Node.js 20 or newer:

```bash
cd check && npm ci --ignore-scripts && npm run check
```

## How links are found

**Declared links** come first. If a file says itself that two terms are the same, the app takes that over. Such links need no approval, but you can reject them:

| File | Statement |
|---|---|
| Ontology | `owl:sameAs`, `owl:equivalentClass`, `owl:equivalentProperty`, `skos:exactMatch` |
| OpenAPI, JSON Schema | `x-jsonld-type` names the class, `x-jsonld-context` the properties ([draft](https://datatracker.ietf.org/doc/draft-polli-restapi-ld-keywords/)). The context has to be in the file, not behind a URL |
| Thing Description | `@type` of the thing and of its properties, actions and events |
| Any two | Both describe a term with the same IRI |

If the other ontology isn't loaded yet, the link appears as soon as it is. Weaker statements such as `skos:closeMatch`, `rdfs:subClassOf` or Brick's "replaced by" are not used. A thing is strictly speaking an *example* of its `@type`, not the same as it.

**Suggested links** are found by rules:

1. **Names:** two classes of different publishers match if their names are equal, ignoring spelling and endings such as `_details`. If one name is only part of the other (`address`, `PostalAddress`), at least two properties have to match as well. Long variants such as `three_d_secure_…_shipping_address` are left out if the plain `address` of the same API fits as well. A description can also give the other name: RealEstateCore calls a level "a.k.a. storey".
2. **One link per class:** each class is linked only to its best partner, preferring classes that many sources share. So hubs emerge, and a group of ten classes needs nine links to review instead of 45.
3. **Properties** of linked classes match by name, or because the description of one is about the other: PayPal's `admin_area_2` is "a city, town, or village", and Square's `locality` "the city or town".
   Properties that the hub doesn't have are compared with the rest of the group.
4. **Approved names are learned:** after you link `state` and `region` once, the pair is recognised elsewhere.

The rules are in `suggest-class-links`, `suggest-property-links` and `suggest-group-properties` (`.query.sql`) in `model/dj-query-catalog`. They contain no vocabulary of the domain, only lists of technical words to ignore.

## Tests

The tests click through the app in a browser and check the database. They need a running platform with loaded data, Node.js 22.12 or newer, Google Chrome and internet access:

```bash
set -a; . ./.env; set +a
DJ_URL=$DASHJOIN_BASE_URL DJ_USER=$DASHJOIN_USER DJ_PASSWORD=$DASHJOIN_PASSWORD npx @dashjoin/test
```

They take about a minute. They decide only on temporary test sources, which are removed afterwards, but they also load some real sources again. Some expect today's field names, so they fail if a publisher renames one. Use an `admin` user, and never run them against a production system.

To check the configuration for errors, run `$djLint()` as an expression on the platform.

## Folders

| Folder | Content |
|---|---|
| `assets` | logo, theme and login page |
| `check` | checks for pull requests |
| `docs` | design |
| `model` | the app: database, functions, queries, pages, menu, and the files for sources and links |
| `test` | app tests |
| `upload` | table script |

Passwords, logins and the key file `model/.secrets.id` stay out of git. Keep it that way: the key decrypts credentials stored in the app.

## Credits

The idea builds on the talk *Towards a Polyglot Domain Model Library* by Veronika Haderlein-Høgberg (Siemens, Connected Data London 2024) and on the [Italian schema editor](https://teamdigitale.github.io/dati-semantic-schema-editor/latest/).

No license has been chosen yet.
