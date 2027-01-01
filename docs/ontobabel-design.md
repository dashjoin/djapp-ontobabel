# Design: OntoBabel

**One domain, many languages.**

Status: 2027-01-01. Stage 0 is built; stages 1 to 3 are a proposal. Where stage 0 differs from this design, see [section 11](#11-stages).

## 1. Vision

There are many ways to write down what "customer" means: a database schema, an API, a JSON Schema, an OWL ontology, an object model, a data catalog. Each is a model of the domain, whether or not anyone calls it an ontology.

> **Every system already has an ontology. We read them all, whatever the language, and show how they fit together.**

**The story behind the name:** the Tower of Babel failed when its builders stopped speaking the same language. Companies have the same problem, and the usual answer is another tower: one ontology everyone must adopt. OntoBabel lets everyone keep their language and maps between them.

**Four principles**

1. **Accept every model.** All formats are valid inputs. An OWL ontology is one input among others.
2. **Don't judge, but show the origin.** An official standard and a quick API draft are both accepted, and users can see which is which.
3. **Connect, don't replace.** The result is a **shared map**: concepts where models overlap, linked to every model that has them. Each source stays valid as it is. The map is not a master model that others must follow.
4. **Suggest, then confirm.** The system analyses and proposes. People confirm, because names mislead.

**What people get**

| Who | Brings | Gets |
|---|---|---|
| Developer | A draft API or schema | Proven definitions to reuse, and where the draft fits |
| Ontologist | An ontology | What is used in practice, and what is missing |
| Data architect | Databases and APIs | The same concept across systems, and where it differs |
| Team with no ontology | Whatever exists | A first shared vocabulary, grown from its own systems |

**The journey:** See what exists → Link what overlaps → Reuse good definitions → Improve the models.

**Purpose:** a public-data showcase for the Dashjoin platform, like PASCAL. We are not a vendor in this field. This is not an editor, registry, validator or text-to-SQL tool. Its core is mapping and aligning; translating a structure into another format is a later extra (stage 3).

**Origin:** the idea builds on the talk *Towards a Polyglot Domain Model Library* by Veronika Haderlein-Høgberg (Siemens, Connected Data London, December 2024). "Polyglot domain model" is their term, so agree with them before using it as a name. The [Italian schema editor](https://teamdigitale.github.io/dati-semantic-schema-editor/latest/) is the second inspiration: it brings official ontologies into everyday API work.

### User story

*The company and people are invented. The field names and ontology gaps are real.*

**Mara** develops APIs at an online shop. **Jonas** maintains the company's ontology. They have never worked together.

**Monday.** Mara needs an API for customer refunds by Friday and asks the app: "I need a data model for customers. Where do I start?" The Customer page shows how Stripe, PayPal and Square describe one, and what they share. Mara copies the suggested schema and adapts it.

**Tuesday.** Mara pastes the draft into *Check my model*. The app recognises Customer, Address and Refund. It also warns about `admin_area_1`: PayPal uses that name for the state, while the similar-looking EU term `adminUnitL1` means the country. Mara picks the right meaning, takes the annotated spec along, and submits it as a source. It took ten minutes, and Mara never had to open an ontology.

**Wednesday.** An admin accepts the source. Jonas opens the ontology's page to see where it fits on the map. Its address and person terms are shared by many sources. Refund isn't in it, although all four payment providers and now Mara's team have one. Jonas finally has evidence for what to add next, and real examples to base it on.

**Thursday.** Jonas confirms the suggested matches and rejects one. The shop's database is connected too, so Customer now shows the `customer` table next to the APIs and the ontology. All of them describe a customer differently, each for a good reason, and everyone can see how they relate.

**Friday.** The API ships. The next developer who needs a refund finds Jonas's new term, with Mara's schema as an example.

**In the partner company there is no Jonas and no ontology.** The app suggests the concepts that recur across its systems. An architect confirms five of them, and exports the company's first shared vocabulary.

- *As a developer, I want to find and reuse a proven definition, so that I finish faster and my API fits with others.*
- *As an ontologist, I want to see what is used and what is missing, so that I improve what people need.*
- *As a data architect, I want to see one concept across databases, APIs and ontologies, so that I know where they differ before I connect systems.*
- *As a team without an ontology, we want to find what our systems already share, so that we can agree on a vocabulary without starting from zero.*

Mara's Monday, pasting a draft on Tuesday, and Jonas's Wednesday work in stage 1 with public sources. Submitting a source, databases and suggested concepts follow in stage 2.

## 2. Origin and related systems

### What we take from the Siemens talk

Siemens first ran a central ontology library on the principle "if it's not in OWL/RDF, it doesn't exist". After about four years, few people outside a small circle created shared ontologies, and code rarely used them. The talk draws four lessons:

| Lesson | In this design |
|---|---|
| Domain models come in all shapes and sizes | All formats load into the same tables |
| Truth is both global and local | The map shows perspectives side by side and never merges them into one |
| Transparency first, harmonization later | Seeing and linking come first. Nobody has to change anything to take part |
| People understand a model by working with it | Entry points are tasks, and every concept gives you something to copy |

**Difference in scope:** their target picture includes a neutral model repository, translation between many formats and a model editor. This app is a small working slice on public data. It maps between models, and later offers simple draft translations, not a full translation service.

### Related systems

| System | Starts from | Produces | How we relate |
|---|---|---|---|
| Italian schema editor | One OpenAPI document and official ontologies | An annotated document | Hand specs over for editing; read its annotations |
| [Sourcemeta One](https://www.sourcemeta.com/) | Curated schemas in Git | Registry, validation, JSON-LD via `x-jsonld-*` | Use its annotation keywords |
| [NVIDIA Auto Ontology](https://github.com/NVIDIA/auto-ontology) | Database schemas, metadata, query history | A draft ontology that experts certify, used to answer questions with SQL | Its ontologies can become a source on the map |
| [Apache Ossie](https://ossie.apache.org/) (incubating) | Semantic models from BI and data tools | A vendor-neutral exchange format with an ontology layer | Export format, and the way in for data catalogs |

**What is different here:** each of these starts from one side. The map puts all sides next to each other. In December 2026 the Ossie converter repository had folders for OWL, RDFS, SHACL, LinkML and many data tools, but none for OpenAPI or JSON Schema.

**Consequences**

- **Follow Ossie's concept model** (entity and value types, `extends`, relationships, multiplicity) for the concepts on the map.
- **Write no OWL exporter.** Export Ossie and use its existing OWL converter.
- **Keep Ossie at the edge.** Its ontology spec is `0.3.0.dev0` and will change. Only import and export depend on it.
- **API links need a workaround.** Ossie's mappings target datasets, so links to API fields go in `annotations`.

## 3. Evidence

I compared the current public specs of Stripe, Adyen, PayPal, Square, commercetools and Plaid (named schemas only).

**Exact matching finds nothing useful.** Among schemas with three or more fields, only one set of field names occurs at more than one provider: `body, headers, status`.

**The concepts are clearly shared:**

| Meaning | Stripe `address` | Adyen `Address` | PayPal `address_portable` | Square `Address` |
|---|---|---|---|---|
| Street line | `line1` | `street` | `address_line_1` | `address_line_1` |
| City | `city` | `city` | `admin_area_2` | `locality` |
| State or region | `state` | `stateOrProvince` | `admin_area_1` | `administrative_district_level_1` |
| Postal code | `postal_code` | `postalCode` | `postal_code` | `postal_code` |
| Country | `country` | `country` | `country_code` | `country` |

**Reuse is missing even inside one API.** Stripe's spec has at least nine separately named schemas with the same six address fields.

**Names alone mislead.** Plaid's `Item` is a bank connection, not a product. Stripe's `..._financial_address` holds bank details. A person therefore confirms matches.

### Checked on 2027-01-01

**schema.org has real gaps for payments.** Checked against the current release, 1,016 classes:

| Concept | schema.org | Providers |
|---|---|---|
| Address, Money, Order, Product, Invoice | Covered by classes | |
| Customer | Only a property, `customer`; no class | Stripe, PayPal and Square have a customer schema |
| Payment | Partly: `PayAction`, `MoneyTransfer`, payment status; no payment record | All four |
| **Refund** | Only refund types for return policies | All four |
| **Dispute** | Nothing; the word doesn't appear in any definition | All four |
| **Payout** | Nothing; the word doesn't appear in any definition | All four use the word, but not with one meaning: a Stripe payout goes to the business itself, PayPal Payouts pay other people. Adyen and Square still need checking |

The finance ontology FIBO has `Payment`, `Payer` and `Payee`, but a search of its class names found no dispute, chargeback, payout or customer refund either. Other ontologies may cover them.

**The EU Core Vocabularies overlap well with customer onboarding:**

| EU term | Provider fields |
|---|---|
| `givenName`, `familyName` | Stripe `first_name`, `last_name`; PayPal `given_name`, `surname` |
| `dateOfBirth`, `citizenship` | Stripe `dob`, `nationality`; Adyen `dateOfBirth`, `nationality`; PayPal `date_of_birth`, `citizenship` |
| `legalName`, `legalFormType` | Adyen `legalName`, `legalForm` |
| `legalIdentifier`, `registrationDate`, `registeredAddress` | Adyen `registrationNumber`, `dateOfIncorporation`, `registeredAddress` |

Gaps in the other direction include political exposure and beneficial ownership. Nationality and citizenship are close, not exact.

**A false friend across both sides:** the EU `adminUnitL1` is normally the country, while PayPal's `admin_area_1` and Square's `administrative_district_level_1` are the state or region.

**Dashjoin handles the large file.** It fetched and parsed Stripe's 8 MB spec in 0.8 seconds and produced field records from it in 0.2 seconds. Loading Stripe and the four PayPal APIs, including the database writes, takes under 2 seconds.

## 4. Sources

| Source | Format | Content | License | Stage |
|---|---|---|---|---|
| [Stripe](https://github.com/stripe/openapi) | OpenAPI | 1,538 schemas, 8 MB | MIT | 0 |
| [PayPal](https://github.com/paypal/paypal-rest-api-specifications) | OpenAPI | Orders, Payments, Invoicing, Products, Disputes, Payouts: 615 schemas | Apache-2.0 | 0 |
| [schema.org](https://schema.org/docs/developers.html) | RDF as JSON-LD | 1,016 classes | check vocabulary terms | 0 |
| [Adyen](https://github.com/Adyen/adyen-openapi) | OpenAPI | Checkout and Legal Entity: 354 schemas | MIT | 1 |
| [Square](https://github.com/square/connect-api-specification) | OpenAPI | 1,478 schemas | Apache-2.0 | 1 |
| EU Core Vocabularies: [person](https://github.com/SEMICeu/Core-Person-Vocabulary), [business](https://github.com/SEMICeu/Core-Business-Vocabulary), [location](https://github.com/SEMICeu/Core-Location-Vocabulary) | RDF, SHACL | Official models for people and companies | none stated on GitHub; check | 1 |
| One open-source shop, e.g. [Medusa](https://github.com/medusajs/medusa) | Database and API | The same product seen twice; not checked yet | check | 2 |
| One semantic model | Ossie | Stands in for a data catalog; example to be chosen | check | 3 |
| One object model | e.g. LinkML or UML | Example to be chosen | check | 3 |

- Files are loaded at run time and not committed. Every source page shows origin, license and load date.
- Databases contribute their empty structure only, no data.
- APIs.guru is not used: the newest entry in its API list dates from April 2023.
- commercetools, Plaid and Mollie can follow once their terms are checked.

## 5. Data model

PostgreSQL, lower-case names, every reference a foreign key. **All formats share the same tables:**

| | API, JSON Schema | OWL / RDF | Database | Object model | Ossie |
|---|---|---|---|---|---|
| `structure` | Schema | Class | Table, view | Class | Concept, dataset |
| `field` | Property | Property | Column | Attribute | Relationship, field |
| `field_target` | `$ref` | Range | Foreign key | Association | Role |
| `structure_link` | `allOf` | Subclass | | Inheritance | `extends` |

**Loaded (written only by ETL)**

| Table | Columns |
|---|---|
| `publisher` | `id`, `name`, `website` |
| `source` | `id`, `publisher` →, `format`, `standing`, `title`, `version`, `url`, `license`, `content_hash`, `loaded_at` |
| `structure` | `id`, `source` →, `name`, `kind`, `iri`, `description`, `field_count`, `removed_at` |
| `structure_link` | `id`, `structure` →, `target` → structure, `kind` |
| `field` | `id`, `source` →, `structure` → (may be empty), `path`, `iri`, `type`, `format`, `required`, `key_position`, `description`, `enum_values`, `removed_at` |
| `field_target` | `id`, `field` →, `target` → structure |
| `endpoint` | `id`, `source` →, `method`, `path`, `summary`, `removed_at` |
| `endpoint_structure` | `id`, `endpoint` →, `structure` →, `direction` |
| `change` | `id`, `source` →, `structure` →, `field` →, `kind`, `old_value`, `new_value`, `detected_at` |

**The map (never overwritten by ETL)**

| Table | Columns |
|---|---|
| `concept` | `id`, `name`, `type` (entity / value), `description`, `description_source` → source, `extends` → concept, `synonyms`, `status`, `sort` |
| `concept_relation` | `id`, `concept` →, `name`, `target` → concept, `multiplicity`, `verbalization`, `synonyms`, `sort` |
| `structure_match` | `id`, `concept` →, `structure` →, `match`, `context`, review columns |
| `field_match` | `id`, `relation` → concept_relation, `field` →, `match`, `note`, review columns |
| `watch` | `id`, `owner`, `source` →, `created_at` |
| `submission` | Stage 2: `id`, `owner`, `title`, `format`, `content`, `status`, `created_at` |

- **`standing`** is standard, organization or application. It describes where a source comes from and never affects its rank.
- **`match`** is exact, close, broader or narrower.
- **`context`** says what a version is for, e.g. "address for card verification". It explains why versions differ.
- **Review columns** are `status` (suggested / confirmed / rejected / false friend), `origin` (annotation / rule / AI / person), `score`, `reason`, `reviewed_by`, `reviewed_at`.

**Choices**

- **Ontologies have no tables of their own.** Linking a concept to an OWL class is a `structure_match` like any other.
- **Concepts hold no truth of their own.** A concept has a short description, borrowed from a source where possible, and its matches as evidence.
- **Nothing is lost by sharing tables, but something is simplified.** OWL axioms, database constraints and JSON Schema conditions are not modelled. Each record links to its original.
- **OWL properties** can belong to several classes or to none. They get one `field` per class with the same `iri`, or one without a structure.
- **Stable IDs** such as `stripe:customer:address` come from the source, so reloads keep confirmed matches.
- **Nothing is deleted on reload.** Missing records get `removed_at`, which also feeds the change list.
- **Nested objects** become dotted field paths up to three levels deep. `allOf` is merged and also kept as a link; `oneOf` / `anyOf` variants are only listed.

## 6. Building the map

Stage 1 starts with 10 concepts: Address, Money, Customer, Payment, Refund, Order, Product, Dispute, Invoice, Payout.

**Matching**

1. **Declared links** come first: `x-jsonld-*` annotations and shared IRIs.
2. **Rules** compare normalised names with synonyms and score how much of a concept is covered.
3. **AI** is optional. It ranks and explains candidates the rules found. Unknown IDs are discarded.
4. **A curator** decides.

**Suggesting concepts (stage 2):** structures that recur across sources but match no concept become candidates, e.g. "six sources have something like a shipment". A curator names, merges or dismisses them. This is how a map starts when there is no ontology.

**Common is not the same as right.** If every source shares a weak model, the map shows agreement. It says "used by 6 of 8 sources", never "recommended".

**Formats differ in difficulty.** Database names are often abbreviated (`CUST_NM1`) and uncommented, so rules also use keys and links to tables already matched. Measure quality per format.

**Quality check:** hand-label the 10 concepts for the four providers and schema.org. Rules must put the right structure in the top three for at least 80% of the combinations where one exists. Otherwise, fix matching before building more pages.

## 7. Pages

| Page | Content | Stage |
|---|---|---|
| **Home** | The vision in one sentence, key figures, tasks to start from | 1 |
| **The map** | Concepts as rows, sources as columns, grouped by format. Filled cells open the match; empty cells mean "no match in the map", not "missing" | 1 |
| **Concept**, record page | Description, **perspectives** side by side with their context, what they share, what only some need, a JSON Schema to copy | 1 |
| **Source**, record page | Where this model fits: concepts it shares, what only it has, and what others have that it doesn't. The same page serves an API, an ontology or a database | 1 |
| **Check my model** | Paste OpenAPI or JSON Schema text: concepts found, warnings about false friends, examples, annotated version | 1 |
| **Review** | Curator's queue: confirm, reject, false friend. From stage 2 also suggested concepts and submissions | 1 |
| **About** | Sources, licenses, method, limits; not affiliated with the publishers | 1 |
| **Compare** | Any two sources side by side, e.g. two APIs, or a database and an ontology | 2 |
| **Graph** | Concept ↔ structures ↔ sources | 2 |
| **Changes / My sources** | Recent changes, and those to sources the user watches | 2 |
| **Ask** | AI chat over the data; answers link to records | 2 |
| **Show as…** (on structure pages) | The structure as JSON Schema, OWL or a SQL table, labelled as a draft, with a list of what was lost | 3 |

**Tasks on Home**

| Task | Leads to |
|---|---|
| "I need a data model for customers. Where do I start?" | Concept |
| "Does my draft fit with what others do?" | Check my model |
| "Who uses my ontology, and what is it missing?" | Source |
| "I'm moving from one system to another" (stage 2) | Compare |
| "We have no shared vocabulary. Where do we start?" (stage 2) | Suggested concepts |

Every statement about use or absence refers to **the loaded sources**, and the pages say so. For large ontologies such as schema.org, only parts near the map's concepts are compared.

**Menu:** *The map* (Map, Concepts, Graph) · *Your model* (Check my model, Compare, My sources) · *Explore* (Sources, Changes, Ask) · *Manage* (Review, curators only)

## 8. Roles and rules

| Role | Rights |
|---|---|
| `authenticated` | Read everything except submissions; manage only their own `watch` and `submission` rows |
| `curator` | Also edit concepts, relations and matches |
| `admin` | Also accept submissions, run loads, connect databases and change configuration |

- Row-level security on `watch` and `submission` uses `owner`. Catalog queries ignore it, so they must filter by user themselves.
- A trigger sets `reviewed_by` and `reviewed_at`.
- **Check my model** accepts text only, up to 1 MB. It fetches no URLs, follows no external references, never evaluates the text and stores nothing.
- **Submitting** is a separate, explicit step that stores the text. It tells the user that the model becomes visible to everyone once an admin accepts it.
- **Databases: structure only, never rows.** Load functions read table metadata and contain no queries on the data. A connected source database is visible to `admin` only. Connect to an empty copy of the schema where possible, since database access alone can't guarantee this.
- There is no general `$eval`.
- Text from sources is untrusted: no active HTML, and passed to the AI only as data.
- AI tools are read-only, the key is stored in Credentials, and usage is limited.

## 9. Loading and exchange

One loader per format, all writing the same records. Adding a format means adding a loader, without changing tables or pages.

| Function | Does | Stage |
|---|---|---|
| `load-openapi` | OpenAPI and JSON Schema | 0 |
| `load-rdf` | OWL, RDFS and SHACL property shapes as JSON-LD | 0 |
| `suggest-matches` | Runs declared links and rules; leaves reviewed matches alone | 0 |
| `export-schema` | A concept as JSON Schema with `x-jsonld-*` annotations | 1 |
| `load-database` | Tables, columns and keys from Dashjoin's own metadata | 2 |
| `suggest-concepts` | Finds recurring structures without a concept | 2 |
| `export-ossie` | The confirmed map as Ossie YAML | 2 |
| `load-ossie`, `load-objects` | Data catalogs and object models | 3 |
| `show-as` | Renders a structure from the shared tables in another format | 3 |

- Loaders skip unchanged files, otherwise they update records and write `change`.
- **Parsing in JSONata works** for the 8 MB Stripe file. Write speed and reloads were tested in stage 0.
- **RDF is the open question.** schema.org and the EU vocabularies offer JSON-LD, which JSONata can read. Many other ontologies exist only as Turtle or RDF/XML and would need converting first.
- **Changes need two versions.** Load an older commit of Stripe and Adyen first, then the current one.

## 10. Demo story (about six minutes)

1. **The opening.** "How many ontologies does your company have? One per system." With Siemens' agreement, tell their experience with a central library.
2. **The map.** APIs and ontologies side by side, all treated alike.
3. **One concept, many perspectives.** Open Address: `city`, `city`, `admin_area_2`, `locality`, and the EU's `postName`. Nobody is wrong, but nobody could see it before.
4. **The developer.** Paste a small customer API into Check my model and get concepts, a warning and an annotated version.
5. **Person in control.** As curator, confirm one match and mark `adminUnitL1` and `admin_area_1` as a false friend.
6. **The ontologist.** Open schema.org's source page: every provider has disputes and refunds, and schema.org has no dispute and only refund types for return policies.
7. **It travels.** Export Address as JSON Schema and the map as Ossie.
8. **The reveal.** Connect a prepared database live and watch it take its place on the map. "These could be your systems."

Steps 1–6 work after stage 1, steps 7–8 after stage 2 (the JSON Schema export already in stage 1).

## 11. Stages

| Stage | Result | Done when |
|---|---|---|
| **0. Proof** | Stripe, PayPal and schema.org in the same tables; Address and its matches on a first map | An API and an ontology fit the shared tables without special cases in the pages; writing and reloading Stripe is fast enough and keeps confirmed matches |
| **1. The map** | Four providers and two ontology families, 10 concepts, all stage 1 pages | The quality check passes, security rules are tested, demo steps 1–6 work for the right roles |
| **2. Your own systems** | In this order: one database, suggested concepts, `export-ossie`, submissions, Compare, Graph, Changes, Ask | One concept is linked in database, API and ontology; no rows are read; the Ossie export passes the project's validator; the whole demo works |
| **3. More languages** | Ossie import, an object model, "Show as…" translation, hand-over to the Italian editor, agent evaluation | |

**Agent evaluation** borrows Auto Ontology's best idea: judge a model by how much it helps. Give an AI agent the same API tasks with the plain and the annotated spec, and compare results.

**Show the Address perspectives and a sketch of the map to two developers, two ontologists and an architect during stage 0.** If none of them sees a use, change the design before stage 1.

Each stage ends with a clean `$djLint()` and app tests.

**Stage 0 is simpler than the design in these points:**

- Removed records are recognised by `seen_at` being older than the source's `loaded_at`, instead of `removed_at`.
- Only the tables and columns that stage 0 needs exist. `endpoint`, `change`, `watch` and `submission` are missing.
- References are defined in Dashjoin, not as database foreign keys, because the load order of the tables is not fixed.
- Matching uses rules only, no declared links. It covers Address, Refund, Dispute and Payout.
- PayPal's Disputes and Payouts APIs are loaded too. The rules found PayPal's `dispute` without having been adjusted to it.
- Values such as Address are recognised by their fields. Entities such as Refund also need a fitting name, because many structures have an amount and a status.
- **Suggested concepts** were moved forward from stage 2 in a first version. The rule compares only structure names across publishers and shows shared field names as a hint. It finds Address, Refund, Dispute and Payout without being told, and 9 of the 10 concepts planned for stage 1 (not Money). It also suggests words with two meanings, such as "review". Naming and merging suggestions, and editing a concept, are still missing.
- **Decisions are saved to a file** in the repository and restored on a new setup. The database remains the working copy; saving is a manual step.
- **W3C vCard** was added as a second ontology. The loader reads OWL restrictions as well as domains; properties that name no class are skipped.
- **A second cluster, buildings,** was added with BOT, Brick and RealEstateCore. Parts of a building are matched by exact name; neighbouring parts raise the score, which tells a BOT space (a room) from a RealEstateCore space (any place). The Siemens Building X APIs fit in, but need Siemens' written permission first.
- Loaders always update; they don't skip unchanged files yet.
- There is no `curator` role yet: only `admin` can review.

## 12. Repository and license

This repository is separate from djapp-pdm, which stays the Siemens and Web of Things version. Its license describes joint work with Siemens and grants limited rights, so this app copies no code, queries or pages from it.

The vision is close to Siemens' own, so talk to them before stage 1 and before publishing anything. Credit the talk on the About page, and keep its slide deck out of this repository.

## 13. Decisions needed

| # | Question | Proposed answer |
|---|---|---|
| 1 | Domain | Payments and commerce |
| 2 | First ontologies | schema.org and EU Core Vocabularies |
| 3 | Name | **Decided:** OntoBabel. A quick check found no such product or GitHub, npm or PyPI project; no trademark search yet |
| 4 | Access | Login required at first |
| 5 | Language | English first, German later |
| 6 | Curator | You or a colleague; needed for stage 1 |
| 7 | Siemens | Talk to co-authors and speakers before stage 1 |
| 8 | AI provider | Decide at stage 2 |
| 9 | Example database | An open-source shop with an API, e.g. Medusa, after a check |
