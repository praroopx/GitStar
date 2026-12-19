# Zapfront

> Type how your business runs. Get a website that brings in leads, and a CRM that keeps them.

**Status:** step 4 of 8 is built. An agent makes the website and the CRM from one long description, checks them against your words and fixes its own mistakes. Publish the website, and its forms fill your board. See the [design](docs/design.md).

![The agent finds and fixes a mistake while it builds](docs/screenshots/step-4/03-building.png)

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

Open http://localhost:3000. To stop, press Ctrl+C and run `docker compose down`. Your data is kept.

## Check it

```bash
bun run typecheck
bun run test
```

Use `bun run test`, not `bun test`: the short form skips the `apps/api` settings. The tests need Postgres running. They use their own temporary database, so your data is safe.

## What's inside

| Part | What it does | Address |
|---|---|---|
| `apps/web` | Next.js pages. Passes `/api/*` on to the API | http://localhost:3000 |
| `apps/api` | Hono API. Better Auth does sign-in, and an AI designs the CRM and the website. Change its port with `API_PORT` | http://127.0.0.1:4000/health |
| Postgres | Stores users, builds, websites, CRMs and their records, and keeps each CRM's data apart | `127.0.0.1:5452` |

`bun run migrate` updates the sign-in tables to match `apps/api/src/auth.ts`, then runs each new file in `apps/api/migrations` once.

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
- Verify emails. Until then, someone can sign up with an email they don't own.

This repo began as GitStar, an earlier idea. Its notes are in [docs/old-gitstar](docs/old-gitstar/design.md).
