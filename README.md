# Zapfront

> Type how your business runs. Get a website that brings in leads, and a CRM that keeps them.

**Status:** step 6 of 8 is built. An agent makes the website and the CRM from one long description, checks them against your words and fixes its own mistakes. Publish the website, and its forms fill your board. Everyone who has the board open sees each change at once, and rules such as "nobody called for 3 days, email Asha" work by themselves. See the [design](docs/design.md).

![The agent finds and fixes a mistake while it builds](docs/screenshots/frost/08-building.png)

## Run it

You need [Bun](https://bun.sh) and Docker running.

First time only:

```bash
bun install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
echo "BETTER_AUTH_SECRET=$(openssl rand -hex 32)" >> apps/api/.env
```

Then put an AI key in `apps/api/.env` as `LLM_API_KEY` (or several comma-separated keys as `LLM_API_KEYS` to rotate through them). A [Groq](https://console.groq.com/keys) key is the fastest one tested. Run `bun run check:keys` to check them (add `-- --live` for a tiny live completion test). A backup key, `LLM_BACKUP_API_KEY`, is optional and used when the main keys are busy.

`DECIDER_API_KEY` is optional too, and makes the builds better. Google's decision model then compares each build with the description. A Gemini key works, so it can be the same as `LLM_BACKUP_API_KEY`. Without it, only the checks in code run.

Every time:

```bash
docker compose up -d --wait
bun run migrate
bun run dev
```

`bun run dev` starts four programs: the web app, the API, a worker and the WebSocket server for live updates. Without Kafka or Redis everything still works, but not live, and automations wait.

Emails from automations don't leave your computer: read them at http://localhost:8452. To send real ones, put the `SMTP_URL` of any email service in `apps/api/.env`.

Open http://localhost:3000. To stop, press Ctrl+C and run `docker compose down`. Your data is kept.

## Check it

```bash
bun run typecheck
bun run test
```

Use `bun run test`, not `bun test`: the short form skips the `apps/api` settings. The tests need Postgres, Kafka and Redis running, as `docker compose up -d --wait` starts them. They use their own temporary database and Kafka topic, so your data is safe.

## What's inside

| Part | What it does | Address |
|---|---|---|
| `apps/web` | Next.js pages. Passes `/api/*` on to the API | http://localhost:3000 |
| `apps/api` | Hono API. Better Auth does sign-in, and an AI designs the CRM and the website. Change its port with `API_PORT` | http://127.0.0.1:4000/health |
| `apps/api/src/worker.ts` | Sends each change from Postgres to Kafka, and from there to Redis and to automations. Does what automations ask | |
| `apps/api/src/live.ts` | WebSocket server. Tells open boards about changes. You can run several behind a load balancer. Change its port with `LIVE_PORT` | through the web app, at `/live` |
| Postgres | Stores users, builds, websites, CRMs and their records, and keeps each CRM's data apart | `127.0.0.1:5452` |
| Kafka | Carries "this lead changed" to whoever needs it | `127.0.0.1:9452` |
| Redis | Tells every WebSocket server at once | `127.0.0.1:6452` |
| Mailpit | Catches every email on your own computer | http://localhost:8452 |

`bun run migrate` updates the sign-in tables to match `apps/api/src/auth.ts`, then runs each new file in `apps/api/migrations` once.

## How live updates work

![Asha moves Kabir, and Bala sees it in another browser, on another server](docs/screenshots/step-5/01-two-browsers.png)

Every change of a lead leaves an event in Postgres, in the same step as the change. The worker sends it through Kafka to Redis, and every WebSocket server that has that CRM open loads the lead and tells its browsers. Only ids travel through Kafka and Redis. Before each message the server checks again who is signed in and on the team. A browser that was away loads its list again when it is back, so it can't miss anything. The plan, with the reasons, is in [docs/plans](docs/plans/2026-12-20-step-5-live-updates.md).

## How automations work

![Rules as sentences, and what they did](docs/screenshots/step-6/01-automations.png)

An owner fills in a sentence: when a new lead comes in, moves to a stage, or is not changed for some days, then give it to a teammate, email someone on the team, or send it to a web address.

| File in `apps/api/src` | What it does |
|---|---|
| `rule.ts`, `automations.ts` | What a rule is, and the routes to make, switch and delete one |
| `automate.ts` | Finds the rule for an event or a silence, notes a run once, does it, and tries again when something is down |
| `call.ts` | Calls a web address, and refuses every address inside our own network |

The plan, with the reasons, is in [docs/plans](docs/plans/2026-12-20-step-6-automations.md).

## How a build works

| File in `apps/api/src` | What it does |
|---|---|
| `build.ts` | Makes the CRM, then the website, then fixes what the checks find, up to 3 times |
| `check.ts` | Checks in code: prices, times, forms, stages and languages |
| `review.ts` | Lists what the owner asked for, and asks the decision model about each point and each sentence |
| `sites.ts` | Serves the website, and turns a filled form into a lead |

What it can't fix, it shows to the owner. The AI never writes code or HTML: it picks from sections that the app draws.

## Who can do what

| Role | Can |
|---|---|
| Owner | Everything, publish the website, and manage the team |
| Member | Add, change and delete records |
| Viewer | Only look |

Every request for a CRM goes through `inWorkspace` in `apps/api/src/workspace.ts`. It checks the role, then switches to a database role that can see that one CRM only. A new table with a `workspace_id` needs the same three things as in `002_teams.sql`: a grant, row-level security and a policy.

## Before it goes on the internet

- Put a load balancer or nginx in front that adds the visitor's real address to `x-forwarded-for`. Until then, all visitors share one sign-in limit (10 tries a minute), and anyone who fakes that header gets past it.
- Use paid AI plans, or read the AI note in the [design](docs/design.md). On Google's free plan, people may read what your users type.
- That same proxy matters for the website forms. Until it adds the address, all visitors share one limit of 10 forms in 10 minutes.
- Give Kafka and Redis a password and keep them off the internet. In `docker-compose.yml` only this machine can reach them.
- Verify emails. Until then, someone can sign up with an email they don't own, and automations would email that person.
- Set `SMTP_URL` and `MAIL_FROM`, and leave Mailpit out.

This repo began as GitStar, an earlier idea. Its notes are in [docs/old-gitstar](docs/old-gitstar/design.md).
