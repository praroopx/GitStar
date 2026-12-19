# Step 4: the builder agent

**Goal:** An owner pastes one long description of their business. An agent builds a CRM and a website from it, checks its own work, fixes it, and shows what it did. A visitor who fills in a form on the website becomes a lead in the CRM.

**Why now:** the owner of this project asked for it on 2026-12-19. It replaces "no website builder in version 1" in [design.md](../design.md), and brings the public form forward from step 5.

## What the trial showed (2026-12-19, real AI, a 330 word description)

- It made 3 lead types (monthly students, crash course, schools), each with its own stages, and a website with a form for each.
- Checks written as code caught real mistakes and reached zero. Example: a form asking for a field the CRM does not have.
- The AI judging its own work never said "done", and contradicted itself between rounds.
- 9 calls and 30,000 tokens in 199 seconds, of which 173 were waiting for Groq's free limit of 8,000 tokens a minute. Three people building at once would each wait much longer. Real use needs a paid plan.

## Decisions

| Question | Decision | Why |
|---|---|---|
| Does the AI write website code? | No. It returns sections (hero, cards, prices, form...) and our pages draw them | Same as the CRM: safe, quick to check, possible to change later. No stranger's script can run on our site |
| Who decides it is finished? | Code checks for exact things, and Google's decision model (`gemini-decision-2`) for meaning. It answers yes or no with a number and never writes text | An AI asked for its opinion never said "done" |
| What is it asked? | The AI lists what the owner asked for as yes/no questions. Each must quote the description, and code checks the quote. Every website sentence is also asked: does it claim something the owner never mentioned? | On 49 hand-judged sentences it caught all 21 invented ones with no false alarm |
| What if it is down? | The build finishes on the code checks, and the owner is told to read the website closely | Honest, and nothing is lost |
| It takes minutes. How? | A build is a row in the database. The page asks for news every 2 seconds | No Redis needed yet |
| What if the API restarts during a build? | The build is marked failed, with "Try again" | Honest, and small |
| When is the website public? | Only after the owner presses Publish | Nothing goes online by surprise |

## The loop

```
description -> CRM -> website -> list of yes/no questions
            -> code checks + decision model -> fix what is clearly wrong (up to 3 rounds)
```
Anything still wrong at the end is shown to the owner in plain words. It is never hidden.

## Shared shapes (written first, agents must not change them)

`apps/api/src/site.ts`: `DraftSite` (names, from the AI), `siteFormat`, `Site` (ids, saved), `toSite(draft, blueprint)`.
`apps/api/migrations/003_sites.sql`: `builds` and `sites`.

```ts
// check.ts
checkBuild(description: string, crm: unknown, site: unknown): { crm: string[]; site: string[] }
// build.ts
type Step = { kind: 'doing' | 'found' | 'fixed' | 'waiting'; text: string; at: string }
build(description: string, onStep: (step: Step) => void | Promise<void>): Promise<{ draft: Draft; site: DraftSite; leftOver: string[] }>
```

| Route | Does |
|---|---|
| `POST /api/builds` `{ description }` | Starts a build: 202 `{ id }`. 20 to 10,000 characters. One at a time per person, and it counts as one of the 10 designs a day |
| `GET /api/builds/:id` | `{ status: 'working' \| 'done' \| 'failed', steps, draft?, site?, leftOver?, message? }`. Only for the person who started it |
| `POST /api/crm` `{ id, draft, site? }` | As before, and saves the website unpublished |
| `GET /api/crm/:crm/site` | `{ site, slug, published }`, or 404 |
| `PATCH /api/crm/:crm/site` `{ published }` | Owners only |
| `GET /api/site/:slug` | Public. `{ site, forms: { [formId]: { id, name, type, options, required }[] } }`. 404 unless published |
| `POST /api/site/:slug/forms/:form` `{ values, website }` | Public. 201. `website` is a hidden trap field: if filled, answer 201 and save nothing |

## Tasks, one agent each

| Round | Agent | Owns these files only |
|---|---|---|
| 1 | Checker | `apps/api/src/check.ts`, `check.test.ts` |
| 1 | Build loop | `apps/api/src/build.ts`, `build.test.ts`, `ai.ts`, `ai.test.ts` |
| 1 | Website look | `apps/web/app/s/**` |
| 2 | API | `apps/api/src/builds.ts`, `sites.ts`, their tests, `crm.ts`, `app.ts` |
| 2 | Owner pages | `apps/web/app/new/**`, `describe.tsx`, `w/[crm]/site/**`, `top.tsx`, `globals.css` |

After each round the results are run, read and tried by hand before the next one starts.

## Rules for every agent

- Text from the AI, owners and visitors is untrusted: checked by the API, shown as plain text.
- Visitors never see CRM data, teammates, field names that are not on the form, or whether a person is already in the CRM.
- A public form can only add a record. It can't read, change or delete.
- CRM data only through `inWorkspace`, or for visitors one function that can do nothing but add.
- No new dependencies. Simple English. Works by keyboard, on a phone, in light and dark (owner pages) .

## Not in step 4

Custom domains, several pages, photos, editing the website by hand, visitor counts, payments. Photos and editing are the likely next wishes.

## Screenshots

1 long description, 2 the agent working with its log, 3 the result before accepting, 4 website on a laptop, 5 website on a phone, 6 all three styles, 7 a visitor's form error, 8 the visitor's thank you, 9 the new lead on the board, 10 unpublished website is not found.
