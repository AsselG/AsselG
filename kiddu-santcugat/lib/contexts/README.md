# How the code is divided

Kiddu has four parts with their own language and rules (bounded contexts):

| Context | What it is about | Where |
|---|---|---|
| **Gathering** | Events and places on their way from a source to families: drafts, the editor's decisions, the daily run | `lib/contexts/gathering`, `pipeline/` |
| **Community** | Families, connections, classes, plans | `lib/contexts/community` |
| **Party** | Birthday invitations, the families' answers, questions to the host | `lib/contexts/party` |
| **Catalogue** | What a visitor sees of the published events, places and casals | `lib/contexts/catalogue` (rules only: its data comes with the site or from Gathering) |

## The layers

```
app/ (pages, routes)   scripts/   pipeline/cli.ts        ask for something
        │
lib/gathering.ts  social.ts  party.ts  catalogue.ts      connect everything (composition)
lib/cleanup.ts    pipeline/run.ts
        │
application/   pipeline/gather/                          what can be done, step by step
        │                     └── ports.ts               what is needed from outside (interfaces)
domain/                                                  the rules; no store, network, settings or clock

adapters/kv.ts   pipeline/fetch.ts   pipeline/extract.ts the outside: store, web pages, AI
```

- **Rules (`domain/`)** are plain functions on plain data. A draft is not a class on purpose: the store compares drafts as JSON to notice that somebody else was faster.
- **Ports** are interfaces. Today one store implements them (`adapters/kv.ts`, on Netlify Blobs or files). Another database means another adapter, connected in the composition files. `lib/cleanup.ts` (the daily deletion) connects Party and Community, so it uses the store too. `app/api/health` and `scripts/` are tools around the store and use it directly.
- **`pipeline/feeds.ts`, `osm.ts`, `verify.ts`** translate what a source says into our own words. They are pure as well.
- `tests/unit/architecture.test.ts` checks these rules in the gate.

## The daily run (`pipeline/gather/`)

| File | Does |
|---|---|
| `gather.ts` | The order of things, per source |
| `source-book.ts` | What `config/sources.yaml` says: which pages are read, which one is the town's feed |
| `read-feed.ts`, `read-other.ts` | A source's answer into candidates |
| `reconcile.ts` | One candidate against the drafts we have: new, updated, or a question for the editor |
| `sweep.ts` | Events no source mentions: gone, past, no longer read |
| `desk.ts` | The only places where the run publishes, withdraws or asks the editor |
| `workspace.ts` | Reads the store once, writes once per source, never over an editor's decision |

## Parties: what is stored stays as it is

Real invitations are stored under the keys in `party/adapters/kv.ts`, and no migration can run on a party that is going on. `tests/unit/live-party.test.ts` holds their exact shape.

Private things (notes, a parent's name, the number of adults) are shown only on the host's page. `party/domain/reply-form.ts` decides what the public form may show; `mergeAnswer` in `party/domain/answer.ts` makes sure a reply never tells whether a note exists.

## Do not move

`pipeline/run.ts`, `lib/gathering.ts`, `lib/store.ts` and `lib/config.ts`: `scripts/morning-read.sh` loads them by path from the version that is live. Their exported names are a contract too.

`scripts/osm-changes.ts` and `scripts/osm/` are started the other way round: from this version, inside the folder of the live one. They use nothing outside `scripts/`.

## Where does my change go?

- A new rule about what families see, or what an editor must answer: `domain/`, with a unit test that needs no store.
- A new button: a use case in `application/`; the route only reads the form and turns the outcome into an address.
- Something new to delete after a while: a step in `lib/cleanup.ts`. Add it at the end: a run that stopped half-way goes on by the order of the steps.
- A new kind of source: a translator beside `pipeline/feeds.ts`, and a reader in `pipeline/gather/`.
