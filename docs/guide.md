# OntoBabel guide

How to set up, use and extend OntoBabel. What it is for and how well it works is in the [README](../README.md).

- [Setup](#setup)
- [Pages](#pages)
- [Who can do what](#who-can-do-what)
- [Adding a source](#adding-a-source)
- [Reviewing links](#reviewing-links)
- [Translating data](#translating-data)
- [Exporting an annotated API](#exporting-an-annotated-api)
- [Sharing sources and links](#sharing-sources-and-links)
- [How links are found](#how-links-are-found)
- [Data model](#data-model)
- [Tests](#tests)
- [Folders](#folders)

## Setup

OntoBabel runs at <https://ontobabel.run.dashjoin.com>. Sign in with Google or register to look around; [adding sources and reviewing links](#who-can-do-what) needs the role `admin`. To run your own, follow these steps.

You need git, Docker with Docker Compose 2.24 or newer, and internet access. The app runs with Dashjoin's [docker-compose](https://github.com/dashjoin/docker-compose) setup, which is included as a git submodule and starts the platform and a PostgreSQL database.

> **Platform version.** OntoBabel needs version 8.0 of the Dashjoin platform, which will be released soon. Until then, [dashjoin.env](../dashjoin.env) selects the development build 7.2.62-newui, and downloading it needs access to Dashjoin's image registry (`docker login ghcr.io`). If you want to deploy before the release, [contact us](https://dashjoin.com/#contact).

### 1. Get the docker-compose setup

Run this in the folder of the app:

```bash
git submodule update --init
```

### 2. Create `.env`

This file holds the passwords and the connection for the commands below. Git ignores it. Create it in the folder of the app and choose two passwords:

```bash
DASHJOIN_BASE_URL=http://localhost:8080
DASHJOIN_USER=admin
DASHJOIN_PASSWORD=<password of admin>
DJ_ADMIN_PASS=${DASHJOIN_PASSWORD}
POSTGRES_PASSWORD=<database password>
```

The password of `admin` is only set on the first start, as long as this folder has no `djusers.properties`.

If port 8080 or 5432 is taken, add `DJ_PORT=<port>` or `POSTGRES_PORT=<port>`, and use the same platform port in `DASHJOIN_BASE_URL`.

### 3. Start

```bash
docker compose up -d
```

On the first start, the app creates its tables. `docker compose logs dashjoin` shows the log, `docker compose down` stops everything and keeps the data.

The app expects the database at the host `postgres`, its name in Docker and Kubernetes. For a platform that runs elsewhere, set `DASHJOIN_DATABASE_POSTGRES_URL`, e.g. to `jdbc:postgresql://localhost:5432/postgres`, and `DASHJOIN_DATABASE_POSTGRES_PASSWORD`.

### 4. Load the data

The sources and the decisions on links are saved in this repository. Restore them, which also downloads the sources and looks for links. This takes about 20 seconds:

```bash
set -a; . ./.env; set +a
curl --fail-with-body -sS -u "$DASHJOIN_USER:$DASHJOIN_PASSWORD" -H 'Content-Type: application/json' \
  -d "{\"expression\": \"\$call('restore-decisions')\"}" "$DASHJOIN_BASE_URL/rest/expression"
```

With the development build 7.2.62-newui, the answer names one source that could not be loaded: the file of Asana is larger than this build allows. Everything else works without it.

Open <http://localhost:8080/page/Home> for an overview, or <http://localhost:8080/page/Groups> for the result. A **?** marks names that come from links nobody has approved yet.

## Pages

| Page | Content |
|---|---|
| **Home** (start) | What the app does, with links to the other pages |
| **Groups** | One row per group: its hub, other names, number of sources, links to review |
| **Network** | Sources as circles, with lines as thick as the number of links |
| **Class** | One row per property with all its other names, a comparison with classes you choose, and the links |
| **Translate** | A record of one system in the form of another, with the gaps |
| **Review** | Suggested links, best first, and past decisions. Only an `admin` can decide |
| **Sources** | Add, load again, remove |
| **Backup** | Save and restore what people entered |

## Who can do what

People sign in with a local user, with Google, or with an email address and password. They can register on the login page and reset their password there. A new account works once its email address is confirmed. Google and email accounts use the Dashjoin cloud's login service. The password of a local user can't be reset this way.

| Role | Rights |
|---|---|
| `authenticated` | Read everything. The entry `@EVERYONE` in `model/tenantusers` gives this role to everyone who signs in, so **anyone with an email address who can reach the app can read its data** |
| `admin` | Also add sources, review links and save |

To make someone an admin, add a tenant user with their email address as ID, `active` set and the role `admin`.

Texts from sources are untrusted: they are shown as text and never evaluated. Adding a source makes the platform fetch its address, which is why only an `admin` can do it.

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

If a link is missing, add it by hand at the end of a class page. Like **Approve**, this also approves the properties with the same name.

## Translating data

The page **Translate** turns a record of one system into the form of another: paste a Stripe address, choose PayPal, and get the same address in PayPal's words. It works for any two classes of a group, including the linked objects inside them. The result also comes as a [JSONata](https://jsonata.org) mapping to copy into your own app.

Every field is listed with what happened to it:

| Mark | Meaning |
|---|---|
| **Copied** | Same meaning, and nothing speaks against the same format |
| **Converted** | Dates from or to seconds since 1970, numbers from or to text |
| **Please check** | Taken over, but each side has its own list of values, or nobody says in which unit an amount is |
| **Left out** | Linked, but the value would probably be wrong, e.g. cents on one side only |
| **No match** | No link leads to a field there |
| **Required, missing** | The other system needs this field, and nothing fits |

It is a draft to build on, not a finished integration. A question mark shows that a link is only suggested, so the more links are reviewed, the better the translation. Suggestions that only rest on similar descriptions are left out until somebody approves them, because about a third of them are wrong. The formats are guessed from types and descriptions. Records are not stored. Names from the sources are quoted in the mapping, and the server never runs it.

## Exporting an annotated API

The function `export-openapi` (role `admin`) returns the OpenAPI or JSON Schema file of a source with the meaning of its classes and fields added, as `x-jsonld-type` and `x-jsonld-context` ([draft](https://datatracker.ietf.org/doc/draft-polli-restapi-ld-keywords/)). Others can then use the links without OntoBabel:

```bash
set -a; . ./.env; set +a
curl --fail-with-body -sS -u "$DASHJOIN_USER:$DASHJOIN_PASSWORD" -H 'Content-Type: application/json' \
  -d "{\"expression\": \"\$call('export-openapi', {'source': 'stripe', 'classes': ['address'], 'suggested': true}).openapi\"}" \
  "$DASHJOIN_BASE_URL/rest/expression" > stripe-annotated.json
```

| Argument | Meaning |
|---|---|
| `source` | the API, e.g. `stripe` |
| `vocabulary` | whose terms to use, `schema-org` if left out |
| `classes` | only these classes, all if left out |
| `suggested` | `true` also uses links that nobody has approved. Good for a preview, not for publishing |
| `doc` | the content of the file, if it should not be loaded from the address of the source |

Links pass along: a field linked to PayPal's gets a term if PayPal's has one. Classes that have such annotations already stay as they are. Fields inside nested objects are left out. The answer also has `rows`, a list of everything that was added. Before you publish a changed file of somebody else, check its license.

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
| **Restore** | Brings the files into the database and loads new sources. For sources and publishers the files count, so save your own changes first. If both have a decision on the same link, the newer one counts, and on the same day the one in the database. A decision you took back after saving comes back. What was deleted in the files since the last save or restore is removed from the database, too |
| **Save and remove** | Also removes saved entries that are no longer in the database, e.g. after you removed a source |

After pulling, click **Restore**. **Save** asks for it if entries were deleted in the files, because it would write them again.

- **Nothing unsaved gets lost.** Entries that were never in the files stay, and so do decisions you changed after saving. A source that was deleted in the files stays if it has decisions that are not saved. The message names it, and **Save** would write it back.
- **A source that cannot be loaded does not stop the others.** The message names it with the reason. The next **Restore** tries it again.
- **The app has to know what was there before.** It notes that on each save and restore, so deletions count from the first one on.

### The link tables

They use [SSSOM](https://mapping-commons.github.io/sssom/), an open format for mappings. They are free to use under [CC0](../LICENSES/CC0-1.0.txt), which is noted at the top of each file. The columns are separated by tabs:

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

GitHub checks every pull request ([check.yml](../.github/workflows/check.yml)). It needs no platform: the script in `check` reads the sources with the app's own readers. The result is on the summary page of the run, and mistakes also show up at their lines.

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
5. **Similar descriptions**, if you use Ollama: see below.

The rules are in `suggest-class-links`, `suggest-property-links` and `suggest-group-properties` (`.query.sql`) in `model/dj-query-catalog`. They contain no vocabulary of the domain, only lists of technical words to ignore.

### Similar descriptions with Ollama

Rules can't see that PayPal's `seller_response_due_date` is Square's `due_at`. A language model can, from the descriptions. This is optional and runs on your own computer with [Ollama](https://ollama.com), so nothing is sent elsewhere:

```bash
ollama pull nomic-embed-text
```

Then click **Compare descriptions** on the page **Review** (role `admin`). The first time takes about a minute, later only new or changed descriptions are read. Repeat it after adding sources or linking more classes.

- It compares properties of different publishers within a group of linked classes. Classes are not compared, because the model confuses the same topic with the same thing.
- The suggestions say "similar description" with the similarity, from 85%. They rank below those of the rules, and approving two classes never approves them. In a sample of 138, about 70% were right, so read them.
- The results are kept in the database. Without Ollama the app works as before.

Address and model are in [model/dj-config/ollama.json](../model/dj-config/ollama.json). If the platform runs in Docker, the address is usually `http://host.docker.internal:11434`. Another model may need another limit, see the query `write-similar`.

### Why the rules are made this way

- **Hubs come from the choice of partner.** Every class gets one link, to the best class that is a better hub than itself. Hubs can change when sources are added: Square took over addresses from Stripe for a while.
- **A hub can lack a property or name it in its own way.** Square calls the state `administrative_district_level_1`. Properties without a partner in the hub are therefore compared with the rest of the group.
- **No search words.** An earlier version had hand-written synonyms per concept. Now descriptions and approved links provide them.
- **Classes of one publisher are not compared with each other**, because six PayPal APIs repeat the same schemas. They come together through a shared hub.
- **Deprecated classes are not suggested.**

Known weak spots: the EU `Location` is a place, while Square's is a shop. The EU address shares no property name with the others, so its properties have to be linked by hand. Generic types such as DateTime and Language form groups of little interest.

## Data model

| Table | Columns |
|---|---|
| `publisher` | `id`, `name`, `website` |
| `source` | `id`, `publisher` →, `title`, `format`, `url`, `namespace`, `version`, `license`, `loaded_at` |
| `class` | `id`, `source` →, `name`, `iri`, `description`, `parents`, `deprecated`, `key`, `same_as` |
| `property` | `id`, `class` →, `name`, `iri`, `type`, `targets`, `required`, `description`, `key`, `same_as` |
| `class_link` | `id`, `class1` →, `class2` →, `status`, `score`, `reason`, `reviewed_by`, `reviewed_at` |
| `property_link` | the same with `property1` →, `property2` → |
| `synced` | `id`, `line`: the entries that were the same in the database and in the files after the last save or restore |
| `embedding`, `similar_property` | what the language model read and found. Can be computed again at any time |

- A link is suggested, declared, approved or rejected.
- Groups are computed from the links that are not rejected, and not stored.
- Ids such as `stripe:address:city` come from the source, so loading again keeps the decisions. What is gone from the file is deleted. Decisions on it stay, in case it comes back.
- `same_as` holds the IRIs a file names. They become links when a source with that IRI is loaded.
- `key` is the name in the form that is compared. `parents` and `targets` are lists of class ids in one column.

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
| `assets` | logo, theme, login page and demo video |
| `check` | checks for pull requests |
| `docs` | this guide and images |
| `LICENSES` | the license of the links; the one of the code is in `LICENSE` |
| `model` | the app: database, functions, queries, pages, menu, and the files for sources and links |
| `test` | app tests |
| `upload` | table script |
| `vendor` | Dashjoin's docker-compose setup, a git submodule. Its settings are in `dashjoin.env` |

Passwords, logins and the key file `model/.secrets.id` stay out of git. Keep it that way: the key decrypts credentials stored in the app.
