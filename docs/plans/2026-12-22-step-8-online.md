# Step 8: online

**Goal:** anyone can open Zapfront at a public address, try the demo, make an account, and join by an invite email. The bill has a known size and an alarm.

**Spec:** [design.md](../design.md), milestone 8, "one EC2 machine with Docker Compose to start, plus a billing alarm on day 1".

**Status:** tasks 1 to 6 are being built. Nothing is made at AWS or paid yet.

**Not in this step:** more than one machine, a managed database or Kafka, a copy for testing, taking payments.

## What it costs

AWS's own price list for Mumbai, read on 2026-12-22. A month is 730 hours.

| What | Price | A month |
|---|---|---|
| Machine: `t4g.medium`, 2 processors, 4 GB memory | $0.0224 an hour | $16.35 |
| Its public address | $0.005 an hour | $3.65 |
| Disk, 30 GB | $0.0912 a GB | $2.74 |
| Backups and invite emails, at our size | cents | under $1 |
| **Total** | | **about $23, before tax** |

- **Tax:** billed in India, 18% GST comes on top: about $27.
- **Domain:** a yearly price, paid to whoever sells it. Look it up before buying; it is not in the table.
- **New to AWS?** A new customer gets $100 in credits, and up to $100 more for trying some services. The free plan ends after 6 months or when the credits are used. Someone who has or had an AWS account gets none.
- **AI:** not in the table. It stays on the keys and plans in use now, inside the daily limits of task 4.
- **No surprise from the processor:** the machine runs in "standard" credit mode. Under long heavy load it gets slower, not more expensive.

**Cheaper, not advised:** `t4g.small` with 2 GB is about $15. Kafka alone uses about 700 MB, so memory would be tight.

**Fixed price instead:** Lightsail with 4 GB is $24 and includes the address, 80 GB of disk and 4 TB of traffic. It is simpler, but it can't give the machine its own AWS role, which tasks 3 and 6 use instead of stored keys.

## How it fits together

```
visitor ── https ──> Caddy ──> /api   API      ─┐
                       ├─────> /live  live      ├─> Postgres, Kafka, Redis
                       └─────> rest   website   │
                              worker ───────────┘
```

| Choice | Why |
|---|---|
| Everything on one machine, each program in its own container on the machine's own network | All of them already listen on `127.0.0.1` only. Nothing but Caddy can be reached from outside |
| Caddy in front | It gets and renews the https certificate by itself. It also writes the visitor's real address, which three limits need |
| Caddy sends `/api` and `/live` straight to those programs | Next.js passes on an address that a visitor made up |
| One CloudFormation file makes everything in AWS | The owner uploads it in the AWS website. No AWS key is ever made or shared, and deleting the stack removes it all |
| GitHub builds the images after the tests pass, the machine only downloads them | A build needs more memory than the machine has free |
| GitHub signs in to AWS with a role for this repo's `main` only, and deploys through Systems Manager | No stored AWS key, and no SSH port |

## Rules

1. Secrets are typed by the owner, in the AWS website. Never in chat, in the repo, in GitHub or in a log.
2. The key code in `src/ai.ts` stays as it is.
3. Tests first for API work. No new dependency.
4. Nothing that costs money is made by an agent. The owner presses the button, after seeing the price.
5. The online database starts empty. The CRM on the owner's computer stays there.

## Task 1: containers

**Files:** `Dockerfile`, `.dockerignore`, `deploy/compose.yml`, `deploy/Caddyfile`, `apps/web/next.config.ts`

1. One Dockerfile with two targets, `api` (also runs `worker`, `live` and `migrate`) and `web`. For ARM. Not as root.
2. `deploy/compose.yml` adds the four programs and Caddy to `docker-compose.yml`, without Mailpit. All restart by themselves. Logs are cut at 10 MB.
3. The database gets a random password on the first start, kept on the machine.
4. Caddy: https, `/api` and `/live` to their programs, the rest to the website, and the usual safety headers. An owner's website stays allowed in its own preview.

**Done when:** the same containers run on this computer, and the demo, a typed change, a live update between two windows and an invite work there in the built-in browser. Only ports 80 and 443 answer from another address.

## Task 2: real visitor addresses

**Files:** `apps/api/src/auth.ts` and its test, README

1. A made-up `x-forwarded-for` sent through Caddy is thrown away.
2. Two visitors behind Caddy have their own limits for sign-in, website forms and demos.

**Done when:** a test through the real Caddy container shows both.

## Task 3: the AWS file

**Files:** `deploy/aws.yml`, `deploy/start.sh`

1. Makes: the machine, its disk (encrypted) and fixed address, a firewall with 80 and 443 only, a private bucket for backups, a role for the machine, a role for GitHub, and a budget.
2. The budget emails the owner at 80% and 100% of $40 a month, and when the forecast passes it. It warns, it does not switch anything off.
3. The machine reads its settings from one encrypted parameter, `/zapfront/env`, that the owner fills in.
4. The machine's own AWS keys can't be read from inside the app: `call.ts` already refuses that address, and a test keeps it so.

**Done when:** AWS's own checker (`cfn-lint`) accepts the file, and `start.sh` works on a clean Linux ARM container.

## Task 4: safe for strangers

**Files:** `apps/api/src/auth.ts`, `crm.ts`, `builds.ts`, `team.ts`, a migration, the sign-in and sign-up pages, a new `/privacy` page, tests

1. **Emails are verified.** After signing up you get a link, and it leads back to where you were going, such as an invite. An emailed invite does not count as proof, because the owner who sent it can see its link too.
2. **Forgot your password:** an emailed link that works once, for an hour. There is no way back in today.
3. **One daily limit for the whole site** on AI questions and on invite emails, on top of the ones for each person. Accounts are free, so limits for each person are not enough.
4. **Privacy page** in plain words: what is kept, where, what goes to an AI, and how to have it deleted.
5. **"Report this website"** at the foot of each published website, and a command that takes one offline.

**Done when:** tests cover each point, also that signing up or resetting never tells whether an email has an account.

## Task 5: deploy by pushing

**Files:** `.github/workflows/ci.yml`, `deploy/update.sh`

1. After the tests pass on `main`: build both images, store them at GitHub (free for a public repo), tell the machine.
2. The machine backs up, migrates, starts the new version and asks `/health`. If that fails it starts the old version again.
3. Migrations must work with the version before, because going back does not undo them.

**Done when:** a version that is broken on purpose goes back by itself, tried in the containers of task 1.

## Task 6: backups and watching

**Files:** `deploy/backup.sh`, `deploy/restore.sh`

1. Each night a `pg_dump` goes to the bucket. Kept for 14 days.
2. AWS emails the owner when the machine stops answering its health check, and restarts it.

**Done when:** a backup has really been restored into an empty database, with the same counts.

## Task 7: go online, together

| | Who | What |
|---|---|---|
| 1 | Owner | Makes the AWS account, turns on two-step sign-in, buys the domain |
| 2 | Owner | Uploads `deploy/aws.yml` in the AWS website and presses Create. **From here it costs money** |
| 3 | Owner | Pastes the AI keys and mail settings into `/zapfront/env` |
| 4 | Owner | Points the domain at the address the file shows |
| 5 | Agent | Deploys, and checks everything in the built-in browser at the public address |
| 6 | Owner | Asks AWS to open the mail service for everyone. Until then it only sends to addresses the owner has confirmed |
| 7 | Agent | Puts the link at the top of the README |

**Done when:** on the public address, a stranger opens the demo, a new person joins from an email in a real inbox, the sign-in cookie is https only, and a restart of the machine brings everything back.

## What can go wrong

| | Then |
|---|---|
| AWS says no to the mail service | Any other mail service works by changing `SMTP_URL` |
| The machine breaks | About an hour without the site: make the stack again and restore last night's backup, as the README says. Up to a day of leads can be lost |
| A link goes viral | The daily limits stop the AI and the emails. The rest gets slower |
| Too many people for one machine | First move Postgres to its own service. Not before it is needed |
