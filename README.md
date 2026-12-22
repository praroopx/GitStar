# Zapfront

> Type how your business runs. Get a website that brings in leads, and a CRM that keeps them.

![The first page: what the owner wrote, the website it made, and the CRM it made](docs/screenshots/step-7/01-first-page.png)

A small business owner explains how the business runs, in their own words. An agent makes a website and a CRM from that, checks both against what the owner wrote, and fixes its own mistakes. Leads from the website land on a live board, and simple rules make sure that somebody calls back.

**Status:** all 8 steps are built. What is left is pressing the button at AWS, see [Put it online](#put-it-online).

## Try it in one minute

[Start it](#run-it), open http://localhost:3000 and press **Look around a demo first**. You get a coaching class with leads, rules and a website, without an account. It needs no AI key, and it is deleted after a day.

Then try these:

1. Drag a lead to another stage, with the same board open in a second window.
2. Open **Setup** in the menu with the CRM's name, and type "add a field for school name" (this one needs an AI key). You see before and after, and nothing changes until you approve.
3. Open **Automations** and read what the rules did.
4. Open **Website**, go to its public address, and send its form. The lead lands on the board.
5. Open http://localhost:3000/design for the design system.

![The demo: a board with leads, three rules at work, and no account](docs/screenshots/step-7/03-demo.png)

![A typed change, before and after, waiting for approval](docs/screenshots/step-7/02-change-by-typing.png)

## How it fits together

```mermaid
flowchart LR
  owner([Owner and team]) <--> web[Web app<br/>Next.js]
  visitor([Visitor]) --> web
  web --> api[API<br/>Hono]
  api --> ai[AI models]
  api --> pg[(Postgres)]
  pg -- "events, saved with each change" --> worker[Worker]
  worker --> kafka[[Kafka]]
  kafka --> rules[Automations] --> pg
  kafka --> redis[[Redis]] --> live[WebSocket servers] --> web
```

## The hard parts

| Problem | What we did |
|---|---|
| **An AI that writes code can break or leak anything** | It never writes code. It returns a small JSON blueprint, or a list of allowed changes. Code checks it, a person approves it, and one app draws every CRM from it. |
| **One business must never see another's data** | Postgres row-level security under every query, not only checks in the code. Tests try to get across. |
| **A typed change must never lose data** | Each change is a new version. Removing a field or a stage hides it, and going back brings its answers and leads back. A lead that someone moved meanwhile stays where they put it. |
| **A lead must not be missed when something is down** | A trigger saves the event in the same transaction as the lead. Kafka, Redis or a browser can be away and catch up later. |
| **Automations must not run twice, or let one customer hold up the rest** | Each run has a unique key. CRMs take turns, and a slow address holds up one worker of four. |
| **Rules can call any web address** | `call.ts` resolves the name itself and refuses every address inside our own network. It then connects to exactly the address it checked, and follows no redirect. |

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

Emails don't leave your computer: read them at http://localhost:8452. **Making an account sends one too**, with the link that lets you in. To send real ones, put the `SMTP_URL` of any email service in `apps/api/.env`.

Open http://localhost:3000, make an account, and open the link in the test inbox. To stop, press Ctrl+C and run `docker compose down`. Your data is kept.

## Check it

```bash
bun run typecheck
bun run test
```

Use `bun run test`, not `bun test`: the short form skips the `apps/api` settings. The tests need Postgres, Kafka and Redis running, as `docker compose up -d --wait` starts them. They use their own temporary database and Kafka topic, so your data is safe. CI runs both, and a production build.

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

## How a typed change works

| File in `apps/api/src` | What it does |
|---|---|
| `change.ts` | The eleven allowed changes, and what each does to a blueprint |
| `changes.ts` | Asks the AI for a list of changes, shows them, saves an approved list as a new version, and goes back to an older one |

Going back also makes a new version, so that can be undone too.

## Templates and the demo

`templates.ts` holds the ready ones, written by hand. An owner can also keep a CRM as a template, without its leads. A demo is a template opened by a guest: an account that nobody can sign in to, deleted after a day with everything it made. Guests have small limits, and can't call other web addresses or join a real team.

## How a build works

| File in `apps/api/src` | What it does |
|---|---|
| `build.ts` | Makes the CRM, then the website, then fixes what the checks find, up to 3 times |
| `check.ts` | Checks in code: prices, times, forms, stages and languages |
| `review.ts` | Lists what the owner asked for, and asks the decision model about each point and each sentence |
| `sites.ts` | Serves the website, and turns a filled form into a lead |

What it can't fix, it shows to the owner. The AI never writes code or HTML: it picks from sections that the app draws.

## When someone reports a website

Every published website has a "Report this website" link at its foot. Reports are saved, and mailed to `CONTACT_EMAIL` when that is set. Whoever runs the site then works in `apps/api`:

```bash
bun scripts/website.ts reports        # what is waiting
bun scripts/website.ts off <address>  # the website and its forms are gone for visitors
bun scripts/website.ts on <address>   # it is back, or it may stay
```

The owner keeps the CRM and the leads, sees on the Website page that it was taken offline, and can't publish any website until it is back.

## Who can do what

| Role | Can |
|---|---|
| Owner | Everything, publish the website, and manage the team |
| Member | Add, change and delete records |
| Viewer | Only look |

Every request for a CRM goes through `inWorkspace` in `apps/api/src/workspace.ts`. It checks the role, then switches to a database role that can see that one CRM only. A new table with a `workspace_id` needs the same three things as in `002_teams.sql`: a grant, row-level security and a policy.

## Put it online

One machine at AWS runs everything, for about $23 a month in Mumbai. `deploy/aws.yml` makes it, and [the plan](docs/plans/2026-12-22-step-8-online.md) says why it looks like this.

1. **AWS account:** make one, choose the **Paid plan**, and turn on two-step sign-in. New customers get the free credits on that plan too. The Free plan can't run this machine, and closes the account when it ends. Choose the region **Mumbai (ap-south-1)** for everything below.
2. **Domain:** buy one anywhere.
3. **Email:** in Amazon SES, add your domain and the DNS records it shows. Then make SMTP credentials, and ask for "production access". Until AWS agrees, emails only reach addresses that you confirmed there. Any other service with SMTP works too.
4. **Settings:** in Systems Manager, under Parameter Store, make a parameter named `/zapfront/env` of the type **SecureString**. Fill it in like [deploy/settings.example](deploy/settings.example). This is the only place for your keys. Open it once more with "Show", and check that each setting is still on its own line.
5. **Images:** GitHub builds them on each push to `main`. Open the packages `crm-maker/api` and `crm-maker/web` once and make them public, so the machine can download them. They hold only what is in this repo.
6. **The machine:** in CloudFormation, choose "Create stack", upload `deploy/aws.yml` and fill in your domain and email. **From here it costs money.** For the subnet, take any of the list. Confirm the email that AWS sends you, or no alarm reaches you.
7. **The address:** under "Outputs" is the address. Point your domain there with an A record. The website is up some minutes later. If not, `sudo docker restart zapfront-caddy-1` makes it ask for its certificate again. Until it is up, one email says that it is not well.
8. **Updates:** copy the other outputs to GitHub, under Settings, Secrets and variables, Actions, Variables: `AWS_ROLE`, `AWS_MACHINE` and `AWS_UPDATE`. From then on each push to `main` goes online after the tests. A version that does not come up is replaced by the one before.

The AI keys decide who reads what people type: on Google's free plan, people at Google may. See the AI note in the [design](docs/design.md).

### When it is online

In the AWS website, choose the machine and then "Connect", "Session Manager". There is no SSH.

| To | Type |
|---|---|
| See why it is not well | `sudo journalctl -u zapfront-alive -n 20` |
| See why the first start does not end | `sudo journalctl -u zapfront -n 50` |
| See why an update went back | `sudo journalctl -t zapfront -n 100` |
| Use new settings | `sudo /opt/zapfront/deploy/run.sh` |
| See the backups, or put one back | `sudo /opt/zapfront/deploy/restore.sh`, with a name or `newest` |
| Move to another domain | `sudo nano /etc/zapfront`, change `SITE`, then the line for new settings |
| Get the security updates of Linux, each month | `sudo dnf upgrade -y --releasever=latest && sudo reboot` |
| Read reports of websites | `sudo docker exec zapfront-api-1 bun scripts/website.ts reports` |

An email comes when the website stops answering, the disk is almost full or a night passes without a backup.

### When the machine is lost

1. Write down the name of the old backup bucket. It is under "Outputs".
2. Delete the stack. The bucket stays. Its backups still end after 14 days, so don't wait.
3. Do steps 6 to 8 from above again. The address and the outputs are new.
4. In S3, copy the newest `.dump` from the old bucket to the new one.
5. On the machine, type `sudo /opt/zapfront/deploy/restore.sh` with the name of that file. Not `newest`: that is the empty database of the new machine.

This repo began as GitStar, an earlier idea. Its notes are in [docs/old-gitstar](docs/old-gitstar/design.md).
