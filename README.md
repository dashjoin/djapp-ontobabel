# OntoBabel

**One domain, many languages.**

![Overview: schema.org says addressLocality, PayPal admin_area_2 and Stripe city, and all mean the city of an address. Stripe and PayPal both say payout, but mean different things. OntoBabel loads the models, suggests matches, lets people review them and shares one map.](docs/images/overview.svg)

Every system already has an ontology: an API, a database schema and an OWL file each describe what an "address" or a "refund" is. OntoBabel reads these models as they are and shows on a shared map how they fit together. Nobody has to give up their own model.

OntoBabel is a showcase for the [Dashjoin](https://dashjoin.github.io/platform/latest/) low-code platform. It is not an ontology editor, schema registry or validator.

**Status:** proof of concept with 12 concepts across 12 sources in two clusters: **payments** (Refund, Dispute, Payout) and **buildings** (Site, Building, Floor, Room, Zone, Data point). Address, Person and Customer belong to both. The idea, the plan and the open questions are in the [design](docs/ontobabel-design.md).

## What it shows

| Meaning | schema.org | PayPal Orders | Stripe |
|---|---|---|---|
| street | `streetAddress` | `address_line_1` | `line1` |
| city | `addressLocality` | `admin_area_2` | `city` |
| state or region | `addressRegion` | `admin_area_1` | `state` |

- **The map**: which concept occurs in which source, one map per cluster
- **Concept pages**: the names each source uses for the same meaning, and the matches to review
- **Suggested concepts**: names that recur across publishers and may be worth adding to the map
- **Structure and source pages**: the fields of a structure, and what a source contributes to the map

The app suggests matches, and a person confirms them, because names mislead: a Stripe payout goes to the business itself, while PayPal Payouts pay other people.

## Sources

| Source | Format | License |
|---|---|---|
| [Stripe API](https://github.com/stripe/openapi) | OpenAPI | MIT |
| [PayPal APIs](https://github.com/paypal/paypal-rest-api-specifications): Orders, Payments, Invoicing, Catalog Products, Disputes, Payouts | OpenAPI | Apache-2.0 |
| [schema.org](https://schema.org/docs/developers.html) | RDF (JSON-LD) | see the [schema.org terms](https://schema.org/docs/terms.html) |
| [W3C vCard](https://www.w3.org/TR/vcard-rdf/) | RDF (JSON-LD) | see [W3C copyright](https://www.w3.org/copyright/) |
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

The [Dashjoin installation guide](https://dashjoin.github.io/platform/latest/installation/) describes the ways to run the platform. On the first start, the app creates its tables and the first ten concepts.

### 3. Create `.env`

The commands below read the connection from a file `.env` in this folder. Git ignores it.

```bash
DASHJOIN_BASE_URL=http://localhost:8080
DASHJOIN_USER=admin
DASHJOIN_PASSWORD=<password of admin>
```

### 4. Load the data

Run the two loaders. Then restore the saved decisions, which also looks for matches. This takes a few seconds:

```bash
set -a; . ./.env; set +a
for f in load-openapi load-rdf restore-decisions; do
  curl --fail-with-body -sS -u "$DASHJOIN_USER:$DASHJOIN_PASSWORD" -H 'Content-Type: application/json' \
    -d "{\"expression\": \"\$call('$f')\"}" "$DASHJOIN_BASE_URL/rest/expression" && echo "$f done"
done
```

Open <http://localhost:8080/page/Map>. Matches nobody has reviewed yet are suggestions, marked with **?**.

## Reviewing matches

Open a concept, select rows under **Structures** or **Fields** and click a button. Only the role `admin` can review.

| Button | Meaning |
|---|---|
| **Confirm** | It is the same concept |
| **Reject** | It is not |
| **False friend** | It looks the same but means something else |
| **Reset** | Take the decision back |

A decision on a structure also decides on those of its fields that are still open.

Loading the data again keeps all decisions. Deleting the database loses those you haven't [saved](#saving-decisions).

## Adding concepts

**Suggested concepts** lists names that two or more publishers use for a structure. Several APIs of one publisher count once. Open the structures and compare them first: the same name can mean something else, and the app can't judge that. Only the role `admin` can decide.

| Button | Meaning |
|---|---|
| **Add to the map** | Creates the concept, with the field names the publishers share as its parts, and looks for matches. Needs at least two shared field names |
| **Dismiss** | Hides the suggestion |
| **Take back** | Undoes either one, unless matches of the concept have been reviewed |

Concepts that share fewer field names, such as Order, have to be written by hand in [upload/init.sql](upload/init.sql). Added concepts, like all decisions, are stored in the database until you save them.

## Saving decisions

Reviews, added concepts and dismissed suggestions are stored in the database. The page **Backup** (role `admin`) saves them to [model/dj-config/decisions.jsonl](model/dj-config/decisions.jsonl), one decision per line. **Saving is not automatic:** save after reviewing, then commit the file.

| Button | Meaning |
|---|---|
| **Save** | Writes all decisions to the file. Refuses if the file has decisions that the database lacks, so that a new setup can't erase them |
| **Restore** | Brings the decisions from the file into the database. If both have a decision on the same match, the newer one counts. A decision you reset or took back after saving comes back |
| **Save and remove** | Also removes the saved decisions that are no longer in the database, e.g. after you took back a concept |

After pulling a newer file, click **Restore**. The file contains the user names of the reviewers.

## How matching works

- **Values** such as an address are recognised by their fields: how much of the concept is covered, and how much of the structure is about it.
- **Entities** such as a refund also need a fitting name, because many structures have an amount and a status.
- **Parts** such as a floor are recognised by their exact name, because building ontologies give them few fields. Other parts next to them raise the score: a parent or child class, a field of that type, or the same parent class.
- A field matches by its name or, failing that, by the first words of its description.

The first ten concepts and their search words are written by hand in [upload/init.sql](upload/init.sql). The rules are in `suggest-structures.query.sql` and `suggest-fields.query.sql` in `model/dj-query-catalog`.

## Adding a source

Add an entry to [upload/sources.json](upload/sources.json) and repeat step 4. No tables or pages need to change.

| `format` | What it reads |
|---|---|
| `openapi` | OpenAPI 3 as JSON |
| `rdf` | RDFS, OWL and SHACL ontologies as JSON-LD. Also set `namespace` to the start of the ontology's own IRIs, e.g. `https://w3id.org/bot#` |

Set `cluster` to `payments` or `buildings` to show a source in one map only. Without it, it appears in both. A new cluster also needs a table on the page Map and an entry in the menu.

An ontology needs to say which class a property belongs to, with a domain, schema.org's `domainIncludes`, an OWL restriction or a SHACL property shape. Inherited properties stay with the parent class. Properties without a class are not loaded. In vCard that applies to most of them, such as `hasEmail`; its Address is complete.

## Tests

The tests click through the app in a browser and check the database. They need a running platform with loaded data, Node.js 22.12 or newer, Google Chrome and internet access:

```bash
set -a; . ./.env; set +a
DJ_URL=$DASHJOIN_BASE_URL DJ_USER=$DASHJOIN_USER DJ_PASSWORD=$DASHJOIN_PASSWORD npx @dashjoin/test
```

They take about half a minute. They review only temporary test data, which is deleted afterwards, but they also load all sources again. Some expect today's field names, so they fail if a publisher renames one. Use an `admin` user, and never run them against a production system.

To check the configuration for errors, run `$djLint()` as an expression on the platform.

## Folders

| Folder | Content |
|---|---|
| `assets` | logo and theme |
| `docs` | design |
| `model` | the app: database, functions, queries, pages and menu |
| `test` | app tests |
| `upload` | table script and list of sources |

Passwords, logins and the key file `model/.secrets.id` stay out of git. Keep it that way: the key decrypts credentials stored in the app.

## Credits

The idea builds on the talk *Towards a Polyglot Domain Model Library* by Veronika Haderlein-Høgberg (Siemens, Connected Data London 2024) and on the [Italian schema editor](https://teamdigitale.github.io/dati-semantic-schema-editor/latest/).

No license has been chosen yet.
