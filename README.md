# OntoBabel

**One domain, many languages.** How APIs, ontologies and devices can understand each other without agreeing on a common model.

![Overview: schema.org says addressLocality, PayPal admin_area_2 and Stripe city, and all mean the city of an address, so they are linked directly. Stripe and PayPal both say payout, but mean different things. You add web addresses, OntoBabel suggests links, people review them, and everyone can look up what something is called elsewhere.](docs/images/overview.svg)

**Watch the demo on YouTube** (77 seconds, or the [version without sound](https://ontobabel.run.dashjoin.com/assets/demo.mp4)):

[![Play the demo video: a Stripe address is typed in and shown in PayPal's words](docs/images/demo.jpg)](https://youtu.be/RY6cbtMUqSY)

## Summary

Every system already has an ontology. An API, a JSON Schema and an OWL file each describe what an "address" or a "refund" is, whether or not anyone calls that an ontology. The usual way to connect them is one more model that everybody has to adopt, and that rarely happens.

OntoBabel takes the opposite way. It reads published models as they are and links them **directly to each other**: Stripe's `city` is PayPal's `admin_area_2` and schema.org's `addressLocality`. It adds no vocabulary of its own. Software suggests the links, people decide, and the result is a shared, open map.

The proof of concept covers 33 sources from 22 publishers, with more than 10,000 classes and 58,000 properties. It is built with [Dashjoin](https://dashjoin.github.io/platform/latest/), the open-source platform for verifiable agentic engineering.

**[Try it live](https://ontobabel.run.dashjoin.com)** (sign in with Google or register) · **[Run it yourself](docs/guide.md#setup)** · **[Contribute sources and links](docs/guide.md#sharing-sources-and-links)** · **[Guide](docs/guide.md)** · **[Article](https://dashjoin.medium.com/every-api-already-has-an-ontology-82dfe4a5706b)**

> **Running your own** needs version 8.0 of the Dashjoin platform, which will be released soon. Want to deploy OntoBabel before that? [Contact us](https://dashjoin.com/#contact).

## 1. The problem

The Tower of Babel failed when its builders stopped speaking the same language. Companies have the same problem, and their usual answer is another tower: one ontology that everyone must use. Siemens describes what happens then in the talk *Towards a Polyglot Domain Model Library*: a central library on the principle "if it's not in OWL/RDF, it doesn't exist". After about four years, few people outside a small circle created shared ontologies, and code rarely used them.

Meanwhile, practitioners describe the same things again and again, in their own words:

| Meaning | Stripe | Adyen | PayPal | Square | schema.org |
|---|---|---|---|---|---|
| Street | `line1` | `street` | `address_line_1` | `address_line_1` | `streetAddress` |
| City | `city` | `city` | `admin_area_2` | `locality` | `addressLocality` |
| State or region | `state` | `stateOrProvince` | `admin_area_1` | `administrative_district_level_1` | `addressRegion` |
| Postal code | `postal_code` | `postalCode` | `postal_code` | `postal_code` | `postalCode` |
| Country | `country` | `country` | `country_code` | `country` | `addressCountry` |

Nobody here is wrong. But nobody can see that they mean the same, so every integration project finds it out again.

**Comparing names is not enough, in either direction:**

- **Same meaning, different names.** We compared the public APIs of Stripe, Adyen, PayPal, Square, commercetools and Plaid. Among their schemas with at least three fields, just one set of field names occurs at more than one provider, and it is a technical one: `body, headers, status`.
- **Same name, different meaning.** A Stripe payout goes to the business itself, while PayPal Payouts pay other people. Plaid's `Item` is a bank connection, not a product. The EU's `adminUnitL1` is normally the country, PayPal's `admin_area_1` the state.

**Standards don't close the gap alone.** schema.org covers addresses, orders and invoices well. But in January 2027 it had no class for a customer, a refund, a dispute or a payout, although all four payment providers we loaded deal with refunds and disputes. In other places standards and practice are close without knowing it: the EU Core Vocabularies and the onboarding APIs of Stripe and Adyen describe largely the same facts about people and companies.

## 2. The idea

> Every system already has an ontology. Read them all, whatever the language, and link them directly to each other.

Four principles follow from this:

1. **Accept every model.** An OWL ontology is one input among others. So is an API or the description of a sensor.
2. **Don't judge, but show the origin.** An official standard and a quick API draft are both accepted, and everyone can see which is which.
3. **Link, don't add.** There are no concepts of our own and no master model. Each source stays valid as it is. An early version of OntoBabel had its own list of concepts, and that turned out to be one more ontology to maintain.
4. **Suggest, then confirm.** Software proposes, people decide, because names mislead.

**Who gets what out of it**

| Who | Asks |
|---|---|
| Developer | What do others call this, and which definition can I reuse? |
| Ontologist | Who describes the same thing in practice, and with which properties? |
| Data architect | Where do two systems mean the same, and where do they differ? |

## 3. How it works

```mermaid
flowchart LR
  A["Published models<br/>OpenAPI, JSON Schema, RDF,<br/>SHACL, Thing Descriptions"] --> B["Classes and<br/>properties"]
  B --> C["Links stated<br/>in the sources"]
  B --> D["Suggested links<br/>rules, language model"]
  D --> E{"A person<br/>decides"}
  C --> F["Groups of things<br/>that mean the same"]
  E --> F
  D -. "open, marked with ?" .-> F
  E --> G[("Files in Git")]
```

**Reading.** People enter only web addresses. An API schema becomes a class just like an OWL class, and both end up in the same tables. Title, publisher, version and license come from the file.

**Linking.** There is one kind of link: "means the same". It can come from three places.

| Origin | Example | Counts as true? |
|---|---|---|
| **Declared**: the source says so itself | `owl:equivalentClass`, `skos:exactMatch`, `x-jsonld-type` in an API, `@type` of a device | Yes, unless a person rejects it |
| **Suggested**: found by rules or a language model | same name, or a description that names the other | No, it waits for a decision |
| **Decided**: approved, rejected or added by a person | PayPal's payout is *not* Stripe's | Yes, it outranks the other two |

**Grouping.** "Same as" passes along: if A is the same as B and B the same as C, all three form a group. Groups are computed, never maintained. They include open suggestions, which the app marks with a **?** until someone decides. Each is named after its class with the most links, its hub. Nobody appoints the hubs: with today's sources, Stripe is the hub for addresses and refunds, and RealEstateCore for parts of buildings.

### Finding links

The rules contain no vocabulary of any domain. They compare names regardless of spelling, `PostalAddress` with `postal_address`, and use what people wrote into the descriptions. PayPal explains `admin_area_2` as "a city, town, or village", which connects it to everyone's city.

- **Each class is linked only to its best partner.** A group of ten classes then needs nine decisions instead of 45.
- **Approved links teach.** Once `state` and `region` are linked, the pair is recognised elsewhere.
- **A language model helps where words differ.** From the descriptions it finds that PayPal's `seller_response_due_date` is Square's `due_at`. It runs on your own computer with Ollama and is optional. We let it compare only properties of classes that are already linked. On whole classes it confused the same topic with the same thing, such as an occupancy zone with an occupancy sensor.

The [guide](docs/guide.md#how-links-are-found) has the details.

### Using the links

A link map becomes useful once it does some work. The page **Translate** turns a record of one system into the form of another: paste a Stripe address, choose PayPal, and get the same address in PayPal's words. It also gives you the mapping, to use in your own app.

It is honest about what it can't do. Each field is marked as copied, converted, to be checked, left out or without a match. So the gaps between two systems become visible too. The result is a draft to build on, not a finished integration. The [guide](docs/guide.md#translating-data) explains the marks.

### Sharing the map

Git holds only what people decided: one small file per source, and one table of links per pair of sources. Everything else can be computed again. The tables use [SSSOM](https://mapping-commons.github.io/sssom/), an open format for mappings, so they are useful without OntoBabel too.

Anyone can propose a source or a link with a pull request. An automatic check loads the sources, makes sure both ends of each link exist, finds contradictions and shows the effect, such as "joins 2 groups into one of 21 classes". That matters, because one wrong link can merge two large groups.

## 4. Results so far

As of January 2027:

| | |
|---|---|
| Sources | 33 from 22 publishers: payments, accounting, people, health, buildings, devices, data catalogs, software development |
| Size | about 10,400 classes and 58,000 properties |
| Links between classes | 30 declared, 429 suggested |
| Links between properties | 117 declared, 916 suggested, 138 of them by the language model |
| Groups | 210. The largest, address, joins 22 classes from 12 publishers |
| Time | about 20 seconds to load all sources and find links, plus about a minute for the language model the first time |

**What we learned**

- **Few links are declared.** Only 30 of 459 links between classes come from the sources themselves, mostly between ontologies and from devices to ontologies.
- **Hubs emerge where standards are missing.** For refunds and disputes, APIs take the role that schema.org has elsewhere.
- **The language model is an assistant, not a judge.** Of its 138 suggestions, about 70% looked right when we read them.

### Limits

- **The suggestions have not been reviewed yet.** The numbers above count suggestions, not confirmed links.
- **Some suggestions are wrong**, PayPal's payout among them. Unrelated domains are prone to this: a job is a build step at GitHub and a position at Square.
- **Some links are missed**, such as `room` and BOT's `Space`, until a person adds them.
- **"Same" is meant loosely.** A link says that two things have the same meaning, not that their values can be copied: one API gives amounts in cents, another as decimal text. **Translate** guesses such differences from types and descriptions, and leaves out what is probably wrong. In strict OWL terms, even `owl:equivalentClass` would claim more.
- **Classes of one publisher are not compared with each other.** They come together through a shared partner elsewhere.

## 5. Related work

| Work | Starts from | Produces | Relation to OntoBabel |
|---|---|---|---|
| *Towards a Polyglot Domain Model Library*, Siemens | Domain models of all kinds in one company | A vision for a neutral model library | The main inspiration. OntoBabel tries out a small part of it on public data |
| [Italian schema editor](https://teamdigitale.github.io/dati-semantic-schema-editor/latest/) | One API and official ontologies | An API annotated with ontology terms | OntoBabel reads such annotations as declared links |
| [Sourcemeta One](https://www.sourcemeta.com/) | Curated schemas in Git | A schema registry with validation | The same annotation keywords |
| [NVIDIA Auto Ontology](https://github.com/NVIDIA/auto-ontology) | Databases and query history | A draft ontology that experts certify | Creates an ontology, where OntoBabel links existing ones |
| [Apache Ossie](https://ossie.apache.org/) (incubating) | Models of BI and data tools | A neutral exchange format | A candidate for import and export |

The tools among them each start from one side. OntoBabel puts all sides next to each other. It is not an ontology editor, schema registry or validator.

From the Siemens talk we took four lessons: models come in all shapes and sizes, truth is both global and local, transparency comes before harmonization, and people understand a model by working with it.

## 6. What could come next

- Databases as sources, with their structure only
- Export of approved links as OWL or Ossie
- Comparing your own draft with the loaded sources
- A stronger language model that explains or pre-sorts suggestions
- A role for reviewers who are not administrators

## 7. Sources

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

## License

- **Code and documentation:** [Apache License 2.0](LICENSE), copyright 2027 Dashjoin
- **Links in [model/links](model/links):** [CC0 1.0](LICENSES/CC0-1.0.txt), so anyone can use them for anything, without naming us

The sources keep the licenses of their publishers, listed above. Contributions come under the same licenses.

## Credits

The idea builds on the talk *Towards a Polyglot Domain Model Library* by Veronika Haderlein-Høgberg (Siemens, Connected Data London 2024) and on the [Italian schema editor](https://teamdigitale.github.io/dati-semantic-schema-editor/latest/).
