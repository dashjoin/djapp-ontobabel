# Design: OntoBabel

**One domain, many languages.**

Status: 2027-01-01. The first version is built. It was redesigned the same day: an earlier version had its own list of concepts, which turned out to be one more ontology to maintain. Now sources are linked directly.

## 1. Vision

There are many ways to write down what "customer" means: a database schema, an API, a JSON Schema, an OWL ontology, an object model, a data catalog. Each is a model of the domain, whether or not anyone calls it an ontology.

> **Every system already has an ontology. We read them all, whatever the language, and link them directly to each other.**

**The story behind the name:** the Tower of Babel failed when its builders stopped speaking the same language. Companies have the same problem, and the usual answer is another tower: one ontology everyone must adopt. OntoBabel lets everyone keep their language and links them.

**Four principles**

1. **Accept every model.** All formats are valid inputs. An OWL ontology is one input among others.
2. **Don't judge, but show the origin.** An official standard and a quick API draft are both accepted, and users can see which is which.
3. **Link, don't add.** The result is a network of "same as" links between the sources. There are no concepts of our own and no master model. Each source stays valid as it is.
4. **Suggest, then confirm.** The system analyses and proposes. People confirm, because names mislead.

**What people get**

| Who | Asks |
|---|---|
| Developer | What do others call this, and which definition can I reuse? |
| Ontologist | Who describes the same thing in practice, and with which properties? |
| Data architect | Where do two systems mean the same, and where do they differ? |

**Purpose:** a public-data showcase for the Dashjoin platform, like PASCAL. We are not a vendor in this field. This is not an editor, registry, validator or text-to-SQL tool. Its core is linking.

**Origin:** the idea builds on the talk *Towards a Polyglot Domain Model Library* by Veronika Haderlein-Høgberg (Siemens, Connected Data London, December 2024). "Polyglot domain model" is their term, so agree with them before using it as a name. The [Italian schema editor](https://teamdigitale.github.io/dati-semantic-schema-editor/latest/) is the second inspiration: it brings official ontologies into everyday API work.

## 2. Origin and related systems

### What we take from the Siemens talk

Siemens first ran a central ontology library on the principle "if it's not in OWL/RDF, it doesn't exist". After about four years, few people outside a small circle created shared ontologies, and code rarely used them. The talk draws four lessons:

| Lesson | In this design |
|---|---|
| Domain models come in all shapes and sizes | All formats load into the same tables |
| Truth is both global and local | Linked classes are shown side by side and never merged into one |
| Transparency first, harmonization later | Seeing and linking come first. Nobody has to change anything to take part |
| People understand a model by working with it | Entry points are tasks, and every class page shows real definitions |

**Difference in scope:** their target picture includes a neutral model repository, translation between many formats and a model editor. This app is a small working slice on public data. It maps between models, and later offers simple draft translations, not a full translation service.

### Related systems

| System | Starts from | Produces | How we relate |
|---|---|---|---|
| Italian schema editor | One OpenAPI document and official ontologies | An annotated document | Hand specs over for editing; read its annotations |
| [Sourcemeta One](https://www.sourcemeta.com/) | Curated schemas in Git | Registry, validation, JSON-LD via `x-jsonld-*` | Use its annotation keywords |
| [NVIDIA Auto Ontology](https://github.com/NVIDIA/auto-ontology) | Database schemas, metadata, query history | A draft ontology that experts certify, used to answer questions with SQL | Its ontologies can become a source |
| [Apache Ossie](https://ossie.apache.org/) (incubating) | Semantic models from BI and data tools | A vendor-neutral exchange format with an ontology layer | Export format, and the way in for data catalogs |

**What is different here:** each of these starts from one side. OntoBabel puts all sides next to each other and links them directly. In December 2026 the Ossie converter repository had folders for OWL, RDFS, SHACL, LinkML and many data tools, but none for OpenAPI or JSON Schema.

**Consequences**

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
| **Payout** | Nothing; the word doesn't appear in any definition | All four use the word, but not with one meaning: a Stripe payout goes to the business itself, PayPal Payouts pay other people. Square means the same as Stripe. Adyen has deprecated its Payout API in favour of Transfers |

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

## 4. What people enter

Only two things:

1. **Web addresses of sources.** Format, title, publisher and version are derived from the file. People can correct title, publisher and license.
2. **Decisions on links:** approve, reject, or add one by hand.

Both are saved to files in git, so that people can contribute with pull requests: one JSON file per source and publisher, and one table per pair of sources with the decisions on their links. Small files keep merge conflicts rare. The tables use SSSOM, an open format for mappings, so they are useful without OntoBabel too. They hold user names without the domain, never email addresses.

**Git holds only what people decided.** Suggested links and links declared in the sources can be found again, so they stay out. Where the files and the database differ, the files count for sources, and the newer decision for links. SSSOM stores only the day of a decision; on the same day, the one in the database counts.

**GitHub checks each pull request** without a platform or database, because the readers are plain JSONata and also run in Node. The check loads the sources, verifies each link and shows which groups it would join. It runs without secrets, since anyone may propose an address to load.

Loaded now: Stripe, Square, Xero, GitHub, Jira, Asana, Slack, Twilio, four Adyen and six PayPal APIs, Thing Descriptions of four LoRaWAN sensors, HL7 FHIR, schema.org, GS1, DCAT, W3C vCard, three EU Core Vocabularies, BOT, Brick and RealEstateCore. The EU vocabularies needed a third reader, because they are SHACL profiles without classes of their own. The sensors name their Brick class themselves. GitHub is about something else than the other sources, so most of its few suggestions are wrong: a job there is a build step, at Square a position. The Siemens Building X APIs may fit in too, but need Siemens' written permission first.

Files are loaded at run time and not committed.

## 5. Data model

| Table | Columns |
|---|---|
| `publisher` | `id`, `name`, `website` |
| `source` | `id`, `publisher` →, `title`, `format`, `url`, `namespace`, `version`, `license`, `loaded_at` |
| `class` | `id`, `source` →, `name`, `iri`, `description`, `parents`, `deprecated`, `key`, `same_as` |
| `property` | `id`, `class` →, `name`, `iri`, `type`, `targets`, `required`, `description`, `key`, `same_as` |
| `class_link` | `id`, `class1` →, `class2` →, `status`, `score`, `reason`, `reviewed_by`, `reviewed_at` |
| `property_link` | the same with `property1` →, `property2` → |

- An API schema is a class, like an OWL class.
- **A link has one of four states:** suggested, approved, rejected, or declared. Declared links come from the files themselves, so they are read again on each load and not saved. A person's decision counts more.
- `same_as` holds the IRIs a file names. They become links when a source with that IRI is loaded.
- **Groups are computed, not stored.** A group is everything connected by links that are not rejected. Its hub is the class with the most links, and gives it its name.
- `key` is the name in the form that is compared. `parents` and `targets` are lists of class ids in one column, which keeps the model at four tables plus links.
- Stable ids such as `stripe:address:city` come from the source, so loading again keeps the decisions. What is gone from the file is deleted; decisions on it stay, in case it comes back.

**"Same as" is meant loosely.** `owl:sameAs` is for individual things. An export should use `owl:equivalentClass` and `owl:equivalentProperty`, and even those are strong claims: a program would then treat all members of a group as one.

## 6. Finding links

The rules are described in the [README](../README.md#how-links-are-found). Why they are made this way:

- **Hub and spoke comes from the choice of partner.** Every class gets one link, to the best class that is a better hub than itself. On the current data that makes about 430 links to review in about 210 groups.
- **There is more than one hub.** schema.org has no refund or dispute, so Stripe and Square are the hubs there. Hubs can change when sources are added: Square took over addresses from Stripe. In buildings it is RealEstateCore.
- **A hub can lack a property or name it in its own way.** Square calls the state `administrative_district_level_1`. Properties without a partner in the hub are therefore compared with the rest of the group.
- **No search words.** The earlier version had hand-written synonyms per concept. Now descriptions and approved links provide them. Some pairs are missed until a person adds them, e.g. `room` and BOT's `Space`.
- **Classes of one publisher are not compared with each other**, because six PayPal APIs repeat the same schemas. They come together through a shared hub.
- **Deprecated classes are not suggested.** Brick's own Building and Floor are deprecated in favour of RealEstateCore.

**Known weak spots:** PayPal Payouts are suggested as a Stripe payout and have to be rejected by a person. The EU `Location` is a place, while Square's is a shop. The EU address shares no property name with the others, so its properties have to be linked by hand. Generic types such as DateTime and Language form groups of little interest.

## 7. Pages

More sources add rows, never columns.

| Page | Content |
|---|---|
| **Groups** (start) | One row per group: hub, other names, number of sources, links to review |
| **Network** | Sources as circles, lines as thick as the number of links |
| **Class** | Same as, properties with all other names, comparison with chosen classes, links |
| **Review** | Suggested links, best first, and past decisions |
| **Sources** | Add, load again, remove |
| **Backup** | Save and restore what people entered |

## 8. Roles and rules

- Every signed-in user can read. Only `admin` can add sources, decide on links, save and restore.
- Text from sources is untrusted: it is shown as text, and never evaluated.
- Adding a source makes the platform fetch that address, so it is limited to `admin`.

## 9. Demo story

1. **Groups.** "Every system has an ontology. What is an address called elsewhere?"
2. **Address.** `city`, `admin_area_2`, `addressLocality`, `locality`: nobody is wrong, but nobody could see it before.
3. **Network.** Nobody declared a hub, and yet there are some.
4. **Review.** Approve Person, then reject PayPal's payout: same word, different meaning.
5. **Add a source live** and watch it find its place.

## 10. Ideas for later

- Export of approved links as OWL
- Databases as sources, with their structure only
- Comparing a pasted draft with the loaded sources
- AI that explains a suggestion or finds links that the rules miss
- A role for reviewers who are not administrators

## 11. Repository and license

This repository is separate from djapp-pdm, which stays the Siemens and Web of Things version. Its license describes joint work with Siemens and grants limited rights, so this app copies no code, queries or pages from it.

The vision is close to Siemens' own, so talk to them before publishing anything. Credit the talk, and keep its slide deck out of this repository.

## 12. Open questions

| Question | Proposed answer |
|---|---|
| Siemens: permission for the Building X APIs, and the overlap with their talk | Ask before publishing anything |
| License | Choose before the repository goes public |
| Name | **Decided:** OntoBabel. A quick check found no such product or GitHub, npm or PyPI project; no trademark search yet |
