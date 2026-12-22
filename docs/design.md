# Zapfront design

Status: **approved to start.** Facts checked on 2026-12-19. The repo is still called `crm-maker`.

Decided by the owner: TypeScript only, one monorepo, start with Postgres, a basic frontend and a basic backend, auth first, then add one service at a time.

## What it is

A general CRM maker, modelled on GoHighLevel. Anyone types what their business does and gets a working CRM. An agency can make one for each client, from its own templates.

> "I run a coaching class. Parents enquire, take a demo class, then pay monthly."

```
 Enquiry        Demo booked     Joined          Left
 ┌──────────┐   ┌──────────┐    ┌──────────┐    ┌──────────┐
 │ Riya     │   │ Kabir    │    │ Sara     │    │ Dev      │
 │ Class 9  │   │ Sat 5pm  │    │ ₹2,500/m │    │ Too far  │
 └──────────┘   └──────────┘    └──────────┘    └──────────┘
 Type a change: [ add a field for school name            ]
```

## GoHighLevel, checked

- **Plans:** $97 a month (3 client accounts), $297 (unlimited), $497 (resell it under your own brand). Calls, texts, email and AI cost extra.
- **Its core idea:** one agency, many client accounts, and "snapshots" that copy a finished setup from one account to another.
- **It already has** custom objects, pipelines, automations, an AI assistant you type requests to, and an AI helper for automations.
- **Most common complaint in reviews:** it is hard to learn. Reviewers describe 2 to 4 weeks before it makes sense.

So "AI builds it when you type" is not our difference by itself. **Version 1 competes on being simple:** useful in 5 minutes, with no training. The stronger USP is decided later, after real people use it.

## Changed on 2026-12-19: the builder agent

The owner wants more than a CRM: a long description goes in, and a website and a CRM come out. The agent checks and fixes its own work. This was built as step 4, so live updates moved to step 5. The plan is in [plans](plans/2026-12-19-step-4-builder-agent.md).

## Version 1

1. Type your business, get a CRM: record types, fields, stages and sample data
2. Add and edit records in a table, or drag them on a stage board
3. Change the CRM by typing, with a preview and undo
4. Teammates see every change live
5. A public form that turns a visitor into a lead
6. Simple automations (below)
7. Agencies: many client workspaces, save any CRM as a template, own name and logo

**Not in version 1:** funnels, editing the website by hand, calling, texts, WhatsApp, email marketing, calendar booking, payments, courses, ads, reviews, mobile app. GoHighLevel has all of these. Copying them is how this project would never finish.

**It has failed if** one business can ever see another's data, or if a typed change loses someone's data.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A** | **AI writes a blueprint, one app draws every CRM from it (recommended)** | Safe, cheap, easy to undo. Can only do what our blocks allow. |
| B | AI writes real code for each customer | Can do anything. Every customer becomes a separate app to fix, host and secure. |
| C | Start from an existing open-source CRM such as Twenty | Fastest to a full CRM. You learn and own less, and its licence must be checked. |

## How it works

### The blueprint

A JSON description of one CRM, checked by Zod before it is saved:

- **Objects:** for example Student, Class. Up to 10.
- **Fields:** text, number, money, date, choice, phone, email, checkbox, person, link to another object. Up to 50 per object.
- **Stages:** one board per object.
- **Automations** and **form** settings.

Every object and field has a permanent ID. Renaming one never touches the data.

How one is made: ask the model for JSON, check it, send any errors back once, then save a version.

### Changing it by typing

The AI returns a short list of changes, such as "add field School to Student". It does not rewrite the whole blueprint. The user sees the list and approves it. Each approval saves a new version, so undo means going back one.

Removing a field only hides it. The data stays until someone deletes it on purpose.

### The system

This is where version 1 ends up, not where it starts. Milestone 1 has only the website, the API and Postgres. Each other service is added in the milestone that needs it.

```
Browser (Next.js) ──> API (TypeScript) ──> Postgres
   ▲                                       │ saved changes
   │ WebSocket                             ▼
WebSocket servers x2 <── Redis pub/sub <── Kafka: record-events
                                           ├─> live updates
                                           ├─> automations
                                           └─> activity history
```

1. The API saves the record, and a trigger adds an event row in the same database transaction.
2. A small relay sends event rows to Kafka. Nothing is lost if Kafka is down for a while.
3. Three separate readers handle live updates, automations and history.

**Does each tool earn its place?**

- **WebSocket:** teammates on the same board see cards move. Real need.
- **Redis pub/sub:** needed as soon as there are two WebSocket servers.
- **Kafka:** three readers of the same events, and a slow automation never slows the others. At this size a Postgres table would also do. It stays because learning it is a goal.
- **AWS:** one EC2 machine with Docker Compose, made from one file (`deploy/aws.yml`), with a budget that sends emails. With 40 people at once, all of it together used 1.1 GB of memory in a test on our own computer.

### Automations

| When | Then |
|---|---|
| A record is created | Assign it to a person |
| A record changes stage | Email a teammate |
| Nothing happened for N days | Call a web address |

## Data model

| Table | Holds |
|---|---|
| `workspaces` | One CRM: its name, and its logo. An agency simply has one for each client, so there is no table for agencies yet |
| `user`, `members` | Who can open which workspace, as owner, member or viewer |
| `invites` | Links that let one person join, for 7 days. We email them, or the owner sends them |
| `invite_emails` | One row for each invite sent by email, to keep the limit of 50 a day |
| `blueprints` | `workspace_id`, `version`, `definition` (JSON) |
| `builds` | One run of the agent: the description, each step, and the result. Only its maker can read it |
| `sites` | The website of one workspace: its sections, its address, whether it is published, and whether we took it offline |
| `reports` | What visitors said about a published website. Owners can't read it, only whoever runs the site can |
| `ai_requests`, `mail_use` | What was asked of the AI, and how many emails went out, to keep the daily limits |
| `records` | `workspace_id`, `object_id`, `stage_id`, `data` (JSON), `updated_at` |
| `events` | Every change: who, when, what kind, which record, and from which stage to which. Feeds Kafka. The old and new values are added when something reads them |
| `automations`, `automation_runs` | A rule: one "when", one "then". And each time it did something for a lead, with how it went |
| `templates` | A saved blueprint and website of one person, without any customer records |

All customers' records share one table, with an index on `data`. Two people editing different fields of one record both keep their change. On the same field, the last one wins.

## Safety

- **Keeping businesses apart:** Postgres row-level security on every table with a `workspace_id`, plus tests where workspace A tries to read workspace B. These tests come before any live updates.
- **WebSocket:** the server checks the sign-in, the page it comes from and the team when a browser connects, and the sign-in and team again for every message. Kafka and Redis only carry ids.
- **Text typed by users and leads is untrusted.** The AI can only return allowed changes, and a person approves them.
- **Public form:** rate limit and a hidden spam-trap field.
- **Automations:** email goes only to teammates, so it can't send spam. The web address action blocks internal AWS addresses.
- **Personal data:** owners can delete leads. There is no button yet to export or delete a whole CRM or account, so `/privacy` says to write to `CONTACT_EMAIL`.
- **AI cost:** a daily limit per person, one for all demos together, and one of 400 questions for the whole site. Emails have limits for the whole site too, in `mail.ts`.
- **Bad websites:** every published website has a "Report this website" link. `apps/api/scripts/website.ts` lists the reports, takes a website offline and brings it back.

## Milestones

Evenings are rough guesses at about 2 hours each.

| # | Result you can see | New service | Evenings |
|---|---|---|---|
| 1 (done) | Sign up, sign in, sign out, and a private page that shows your name | Postgres, web, API | 4 |
| 2 (built, not yet tried by 3 owners) | Type a business, get a CRM, add records and drag them on the board | none | 8 |
| 3 (done) | Teammates, roles, many workspaces, and the keep-apart tests passing | none | 4 |
| 4 (built) | A long description becomes a website and a CRM. The agent checks and fixes itself, and website forms bring in leads | none | 8 |
| 5 (done) | Two browsers on two servers see the same card move | WebSocket servers, Redis, Kafka | 6 |
| 6 (done) | The automations | automation worker | 6 |
| 7 (built) | Change by typing, undo, templates, own name and logo, a demo without an account, and a new first page | none | 5 |
| 8 (built, not online yet) | Running on AWS with a public link: containers, https, verified emails, updates that go back by themselves, backups | none | 5 |

About 46 evenings, or 9 weeks at 5 evenings a week.

**Stop and check after milestone 2.** Ask 3 small business owners to make their own CRM without help. If fewer than 2 get something they would use within 5 minutes, fix that before building anything else.

## If time runs short, cut in this order

1. Own name and logo
2. "Nothing happened for N days" automation
3. Links between objects

Keep the keep-apart tests, undo, live updates and the AWS deploy.

## Calls made without asking

- Nothing is copied from Quest-AI. It is a separate project and stays as it is.
- Layout: `apps/web` (Next.js) and `apps/api`, with Bun workspaces. Bun also runs the API and the tests. Shared packages are added only when two apps need the same code.
- Sign-in is email and password first. Google comes later, because it needs keys from the owner.
- AI settings live in `.env`: `LLM_BASE_URL`, `LLM_API_KEY` (or comma-separated `LLM_API_KEYS` for round-robin rotation with per-key cooldowns on `429`/`401`/`5xx`), `LLM_MODEL`, and the same settings starting `LLM_BACKUP_`. `DECIDER_API_KEY` turns on the comparison with the description.
- Postgres uses host port 5452, because 5432, 5433 and 5442 are taken on this Mac.
- Payments are left out. The first users are free.

## The AI, checked on 2026-12-19

- **Main: Groq, `openai/gpt-oss-120b`.** In the app, three real CRMs took 2.0 to 3.4 seconds each.
- **Builds:** four real website and CRM builds took 11 to 23 seconds with the rotation, and 94 to 173 seconds with one key.
- **Checker: Google, `gemini-decision-2`.** It answers yes or no questions with a score. On 49 sentences we judged by hand, it found all 21 invented ones and no honest ones. The limits were chosen on the same sentences.
- **Backup: Gemini, `gemini-3.8-flash`.** Good designs, but 43 to 78 seconds each, and some took longer than 90.
- **Groq's free limit is small.** After 4 CRMs in about 11 seconds it asked for a 15 second wait.
- **What they do with the text:** Groq says it does not train on it. Google may use text sent on the free plan to improve its products, people may read it, and it says not to send personal information there. The paid plan is different. Sources: [Groq](https://console.groq.com/docs/legal/services-agreement), [Google](https://aistudio.google.com/docs/terms).
- So only these are ever sent: the business description, the CRM and website made from it while they are checked and fixed, and what an owner types to change the CRM, with the names of its lists, fields, choices and stages. Records people add are never sent to an AI. `/privacy` says the same, so change both.

## Not checked yet

- Twenty's licence
- GoHighLevel's limits on custom objects
- Privacy law for storing other businesses' customer data
