# crm-maker

> Type what your business does and get your own CRM.

**Status:** step 2 of 7 is built: type what your business does, check the design, then add records and drag them on a board. See the [design](docs/design.md).

![A board the AI made for a coaching class](docs/screenshots/step-2/04-board.png)

## Run it

You need [Bun](https://bun.sh) and Docker running.

First time only:

```bash
bun install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
echo "BETTER_AUTH_SECRET=$(openssl rand -hex 32)" >> apps/api/.env
```

Then put an AI key in `apps/api/.env` as `LLM_API_KEY`. A [Groq](https://console.groq.com/keys) key is the fastest one tested. A second key, `LLM_BACKUP_API_KEY`, is optional and used when the first is busy.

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
| `apps/api` | Hono API. Better Auth does sign-in, and an AI designs the CRM. Change its port with `API_PORT` | http://127.0.0.1:4000/health |
| Postgres | Stores users, CRMs and their records | `127.0.0.1:5452` |

`bun run migrate` updates the sign-in tables to match `apps/api/src/auth.ts`, then runs each new file in `apps/api/migrations` once.

## Before it goes on the internet

- Put a load balancer or nginx in front that adds the visitor's real address to `x-forwarded-for`. Until then, all visitors share one sign-in limit (10 tries a minute), and anyone who fakes that header gets past it.
- Use paid AI plans, or read the AI note in the [design](docs/design.md). On Google's free plan, people may read what your users type.
- Verify emails. Until then, someone can sign up with an email they don't own.

This repo began as GitStar, an earlier idea. Its notes are in [docs/old-gitstar](docs/old-gitstar/design.md).
