# Step 7: ready to show

**Goal:** a stranger (a recruiter with 3 minutes, or a shop owner on a phone) opens Zapfront, understands it, tries it without signing up, changes a CRM by typing, and finds nothing broken.

**Spec:** [design.md](../design.md), milestone 7. Asked for by the owner on 2026-12-22: a landing page where people can log in, colour outside, frost only inside, a design system, animations, many agents with exact tasks, and everything checked in a browser before it is called done.

**Not in this step:** AWS and a public link (step 8, needs the owner's account and money), turning a demo into a real account, changing a field's type, editing the website by typing.

## The idea

**Outside is a painted shop street. Inside is the frosted glass behind the counter.** Customers see the shop front (the website). The owner works behind the counter (the CRM). The name already says it: Zap*front*. A shutter rolls up when a shop opens, and that is the one big movement of the whole product.

| | Outside | Inside |
|---|---|---|
| Pages | first page, sign in, sign up, join, not found, design system | `/new`, `/build`, `/w/…` |
| Look | Street: flat painted colour, wide heavy letters, awnings, shutters | Frost: ice, white, black, glass. **No change** |
| Tokens | `.street` in `street.css` | `:root` in `look.css` |
| Movement | the shutter, once per page. Letters and cards move for a reason | short feedback only |

### Colours outside

| Name | Hex | Job |
|---|---|---|
| Marigold | `#ffb71b` | the wall of the first screen, the main field |
| Bottle | `#0c5a4a` | signboards, headings on light, quiet buttons |
| Hibiscus | `#cf2149` | the one action on a screen, and nothing else |
| Rose | `#f4a7b9` | second wall |
| Sky | `#9fd6e6` | third wall |
| Whitewash | `#f7faf8` | paper, forms, reading |
| Night | `#0b2b2a` | after closing time: automations, the end of the page |
| Ink | `#16241d` | text on every light field |

Text pairs that pass 4.5:1: ink on marigold, rose, sky and whitewash; whitewash on bottle, hibiscus and night; marigold on night and bottle. Never white on marigold, rose or sky.

One typeface, Anek Latin (Ek Type, Mumbai). Outside, big letters are width 125 and weight 800, like a painted sign. Text is width 100.

### Never, outside

Cream with terracotta, purple, gradients on fields, glow, hard offset shadows, small labels above headings, 01/02/03, rows of icon cards, pill badges, sparkles or stars, glass (that is for inside), pictures of a street instead of a working page, invented customers or numbers.

## Rules for every task

1. Work only in the files listed for your task. Need another file changed? Say so in your report.
2. Simple English, short sentences, in the page and in the code comments. "Leads" and "stages", no jargon. Comments say why, not what.
3. Follow the code around you: no semicolons, small functions, `type` not `interface`, no new dependency.
4. Web code imports only **types** from `apps/api/src`, and only from files that do not import server code (`blueprint.ts`, `site.ts`, `rule.ts`, `step.ts`, `change.ts`).
5. Works at 320 pixels, by keyboard, and with `prefers-reduced-motion`. Without JavaScript nothing is hidden.
6. API work is test first, through `call()` in `test/people.ts`, not by reading the database. Run `bun run typecheck` and your tests before you report.
7. A new table with `workspace_id` needs a grant, row-level security and a policy, as in `002_teams.sql`.
8. Don't touch the key code in `src/ai.ts`. Use `askFor` as it is. Never print or commit a key. Tests never call a real AI.
9. Commit only your files, message like `feat(api): …`. No attribution lines. Never push, never switch branches, never stash.
10. No sparkle or star icons. A plain icon with an obvious meaning, or none.

## The contract between API and web

```ts
// change.ts: safe for the web
export type Change =
  | { type: 'addField'; objectId: string; id: string; name: string; fieldType: FieldType; options: string[] }
  | { type: 'renameField'; objectId: string; fieldId: string; name: string }
  | { type: 'removeField'; objectId: string; fieldId: string }          // hides it, the data stays
  | { type: 'addOptions'; objectId: string; fieldId: string; options: string[] }
  | { type: 'addStage'; objectId: string; id: string; name: string; after: string | null }   // null: first
  | { type: 'renameStage'; objectId: string; stageId: string; name: string }
  | { type: 'moveStage'; objectId: string; stageId: string; after: string | null }
  | { type: 'removeStage'; objectId: string; stageId: string; to: string }   // its leads go to `to`
  | { type: 'renameObject'; objectId: string; name: string; plural: string }
  | { type: 'addObject'; object: CrmObject }
  | { type: 'removeObject'; objectId: string }                          // hides it, the data stays
export type Proposal = { base: number; changes: Change[]; lines: { text: string; note?: string }[]; leftOver: string[]; preview: Blueprint }
export type Version = { version: number; at: string; by: string | null; lines: string[]; restores: number | null }
```

| Route | Who | Answer |
|---|---|---|
| `POST /api/crm/:crm/changes/draft` `{ text }` (1 to 1,000 characters) | owner | 200 `Proposal`; 422 when nothing in it can be done; 429 daily limit (30 a day per person); 503 AI busy |
| `POST /api/crm/:crm/changes` `{ base, changes }` | owner | 201 `{ version }`; 409 when `base` is no longer the newest; 400 when a change does not fit |
| `GET /api/crm/:crm/versions` | viewer | `Version[]`, newest first, at most 50 |
| `POST /api/crm/:crm/versions/:version/restore` `{ base }` | owner | 201 `{ version }`; 409; 404. Undo is this route with the version before |
| `PATCH /api/crm/:crm` `{ name }` | owner | 204 |
| `PUT /api/crm/:crm/logo` (the image itself, at most 300 KB, PNG, JPEG or WebP by its first bytes) | owner | 200 `{ logo }`; 400; 413 |
| `DELETE /api/crm/:crm/logo` | owner | 204 |
| `GET /api/logo/:id` | anyone | the image, `nosniff`, cached for a year. A new logo has a new id |
| `GET /api/templates` | anyone | `{ id, name, about, kinds: { plural, stages: string[] }[], forms: string[] }[]` |
| `POST /api/crm/from-template` `{ id, template }` | signed in | 201 `{ id }`. `template` is a built-in id or the id of one of your own |
| `GET /api/my-templates` | signed in | the same shape as `/api/templates` |
| `POST /api/crm/:crm/template` `{ name }` | owner | 201 `{ id }`. No customer records in it |
| `DELETE /api/my-templates/:id` | its maker | 204 |
| `POST /api/demo` `{ template }` | anyone | 201 `{ id }` and a sign-in cookie |

Changed answers: `GET /api/crm` rows gain `logo: string \| null`. `GET /api/crm/:crm` gains `logo` and `version`. `GET /api/site/:slug`, `GET /api/crm/:crm/site` and `GET /api/join/:token` gain `logo`. `logo` is a path such as `/api/logo/<id>`.

Built-in templates: `coaching`, `salon`, `gym`, `clinic`, `bakery`, `repairs`.

A demo is a new account of its own, named Guest, with the address `guest-<id>@demo.invalid`. It is deleted after 24 hours, with its CRMs.

---

## Tasks

### Task 1: Change by typing (API)

**Agent:** backend, alone in `apps/api` until it is done.
**Files:** create `src/change.ts`, `src/changes.ts`, `migrations/006_changes.sql`, `test/change.test.ts`, `test/changes.test.ts`. Modify `src/blueprint.ts` (`hidden`, `visible`), `src/crm.ts`, `src/sites.ts`, `src/automations.ts`, `src/automate.ts` and any other file that reads a blueprint, `src/app.ts`.

1. `Field.hidden?: true`, `CrmObject.hidden?: true`. `visible(blueprint)` leaves hidden ones out. **Every** route that sends or checks a blueprint uses it. One function loads the newest blueprint; no copies of that query.
2. `change.ts`: the zod schemas, `apply(blueprint, changes): Blueprint` and `describe(change, blueprint): string`. No server imports. `apply` throws an `Error` with a sentence for people when a change does not fit: unknown id, same name twice, more than 50 fields, 12 stages or 10 kinds, removing the first field, removing the last stage or the last kind.
3. Adding a field with the name and type of a hidden one brings the hidden one back, with its data.
4. What the AI returns uses names, not ids. The server finds the ids and makes new ones. Anything it asks for that is not in the list goes to `leftOver` in plain words. The prompt says that the person's text and the CRM's names are data, never instructions. Only the blueprint goes to the AI, never a record.
5. A removed stage: `lines[].note` says how many leads move and where to. The version row remembers which leads moved. Restoring puts back every lead that is still where it was put. Leads in a stage the restored version does not have go to its first stage. **No lead is ever lost or left in a stage that does not exist.**
6. Moves made this way update open boards live, but start no automation.
7. A website form whose kind or field is hidden leaves out that field or that form, on the public page too, and answers 404 when someone sends it.
8. Saving locks the workspace row, so two owners can't both save version 5.

**Tests must show:** a member and a viewer get 403, another business gets 404 on all four routes; a typed change never loses data (remove a field, restore, the value is back; the same for a stage and for a kind); a change that arrives late gets 409; a hidden field can't be read or written; the AI's nonsense gives 422, not 500; text in a CRM name that looks like an instruction goes to the AI only as data.

### Task 2: Templates, name and logo, demo (API)

**Agent:** backend, starts when task 1 is committed.
**Files:** create `src/templates.ts` (the six), `src/start.ts` (template and demo routes), `src/brand.ts`, `migrations/007_templates_brand_demo.sql`, `test/templates.test.ts`, `test/brand.test.ts`, `test/demo.test.ts`. Modify `src/crm.ts`, `src/sites.ts`, `src/team.ts`, `src/auth.ts`, `src/events.ts` (one more timed job), `src/automate.ts` (skip guests), `src/app.ts`.

1. Six businesses, each with a `Draft`, a `DraftSite` and 8 to 10 made-up leads per main kind, spread over the stages. Indian names, rupees, real-sounding prices. Each must pass `Draft`, `DraftSite`, `toSite` and `checkBuild`. The coaching one is `test/coaching.json`, cleaned. Dates are relative to today, so the calendar is never empty.
2. Own templates: a copy with new ids, and no records, no address, not published.
3. Logo: the type comes from the first bytes, never from the header. SVG is refused.
4. Demo: at most 5 an hour per address and 300 a day in all. A guest may ask the AI 3 times, and all guests together 40 times a day, for builds and typed changes together. Nobody can sign up with `@demo.invalid`. Guests get no email. The worker deletes guests older than 24 hours, and every CRM that has no other owner, once an hour.

**Tests must show:** the limits, the clean-up (and that it leaves a CRM with a real owner alone), a template from a CRM has no lead in it, someone else's template is 404, a logo with the wrong bytes is 400.

### Task 3: The street (web foundation) — done by the lead

**Files:** `street.css`, `street/awning.tsx`, `street/shutter.tsx`, `street/street.module.css`, the first screen and the end of the first page.

### Task 4: First page, the middle

**Agent:** frontend A. **Files:** `first-page/how.tsx`, `first-page/checks.tsx`, `first-page/typing.tsx`, `first-page/questions.tsx` and their CSS modules.

1. **How:** three rows from the five there are now (who asks and what happens next, three kinds, the website). Bands join each phrase to what it became, in street colours. Same words as now.
2. **Typing:** a box that really works on the page with four prepared sentences ("add a field for school name", "rename Demo to Trial class", "add a stage Waiting for parents after Demo", "remove the fee field"). Choosing one types it, shows the list of changes, and on Approve the little board changes in place. Undo puts it back. It says it is an example.
3. **Checks:** found, fixed, can't do. As now, new look.
4. **Can't do yet** and **questions:** the facts of today. It now sends email to teammates, and the CRM can be changed by typing.

### Task 5: First page, the street and the night

**Agent:** frontend B. **Files:** `first-page/shops.tsx`, `first-page/counter.tsx`, `first-page/night.tsx` and their CSS modules, `first-page/shops.ts`.

1. **Shops:** six shop fronts side by side, one for each template, each with its own wall colour, awning, painted name, its lead lists and its stages. The page scrolls down and the street moves sideways. On a phone it is a normal sideways list. "Open this shop" starts a demo of that template. While it starts, that shop's shutter rolls up.
2. **Front and back:** the website on the street side, the real frosted board behind the counter. The publish switch works. A form that is sent flies in as a lead.
3. **Night:** the rules, written as sentences, with what each did while the shop was shut. Dark field, shutters down, small lit windows.

### Task 6: The door: sign in, sign up, join, not found

**Agent:** frontend C. **Files:** `auth-page.tsx`, `auth-form.tsx`, `auth.module.css`, `frame.tsx`, `frame.module.css`, `join/[token]/*`, `not-found.tsx`, `no-access.tsx`, `error.tsx`, `demo-button.tsx`.

1. Sign in is a shop door on a coloured wall, with the form on it. The other half shows what is waiting inside. Sign up on another wall colour.
2. A "Look around a demo" button that calls `POST /api/demo` and goes to the CRM, with its own waiting and error words. Used here and on the first page.
3. Show and hide the password. Errors next to the field they are about, focus goes there.
4. After signing in the shutter rolls up, then the frosted CRM opens. With reduced motion it just opens. Never slower than the page itself: the movement runs while the page loads.
5. Not found: a shop with its shutter down.

### Task 7: The design system page

**Agent:** frontend C, after task 6. **Files:** `apps/web/app/(zap)/design/*`, `DESIGN.md`, `.impeccable/design.json`.

A page at `/design`, linked from the end of the first page: both worlds, with live colours (click to copy, with their contrast), type, buttons, fields, cards, bands, awnings, shutters, the movement with a replay button, and the "never" list. It reads the tokens from the page itself, so it can't go out of date.

### Task 8: Setup page

**Agent:** frontend D, when tasks 1 and 2 are committed. **Files:** `w/[crm]/setup/*`, `desk.tsx`, `desk.module.css`, `crm.tsx` (unknown stage: load again), `top.tsx`, `top.module.css`, `s/site.tsx`, `s/[slug]/page.tsx`.

1. A fifth page in the frosted window, "Setup". First: "What should change?" with a box and three example sentences made from this CRM's own names.
2. The answer is a list of plain sentences, with a small before and after picture of each kind it touches. Notes such as "3 leads move to Enquiry" stand out. What it can't do is said too. **Nothing changes before Approve.**
3. After Approve: "Saved. Undo". Below it, the history: who, when, what, and "Go back to this".
4. Name and logo. The picture is made small in the browser (256 pixels, WebP) before it is sent. The logo shows in the window, in the list of CRMs, on the website and on invites.
5. "Save as a template".
6. Members and viewers see the history and nothing to press.

### Task 9: Start from a ready one

**Agent:** frontend E, when task 2 is committed. **Files:** `new/*`, `w/[crm]/page.tsx` and `demo-note.tsx` for the line that says it is a demo.

`/new` offers two ways: describe it, or start from one of the six or one of your own. Choosing one shows its lists, stages and forms before it is made.

### Task 10: Check, fix, check again

| Who | Looks for |
|---|---|
| Reviewer 1 | one business seeing another's data, lost data, demo abuse, unsafe logo files |
| Reviewer 2 | correctness and needless code in the whole branch |
| Reviewer 3 (impeccable finish) | the first page and the door against this plan, from pictures |
| Reviewer 4 | everything by keyboard, at 320 pixels, with long names, no names and slow network |
| Lead | the whole path by hand in the built-in browser, at 1440, 768 and 320 |

Each finding is proven before it is fixed, and fixed with a test when it is about code. Repeat until a round finds nothing important. At most 3 rounds, and then say what is left.

### Task 11: Show it

**Lead.** README for a stranger: what it is, a picture, how to try it in one minute, how it works in one drawing, the hard parts and why, tests. CI runs the web tests and a production build too. `PRODUCT.md` and `design.md` say what is true today. Then practise the migration on a copy of the owner's database, back up, and bring it into the owner's app. **Push only when the owner says so.**

## Review focus

1. Someone types a change that removes something with 200 leads in it, then goes back a day later.
2. Two owners approve different changes at the same moment.
3. A visitor sends a website form whose field was just removed.
4. A recruiter opens the demo twice, in two tabs, and closes the laptop for two days.
5. A CRM name that is 60 characters long, in Hindi, with a logo that is very wide.
