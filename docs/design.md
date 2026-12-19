# GitStar design

Status: **waiting for approval.** No product code exists yet. Facts below were checked on 2026-12-19.

Diagram: [hld.excalidraw](hld.excalidraw) (open it at excalidraw.com, menu, Open).

## Verdict

The original idea, streaming every GitHub star event, does not hold up. A changed version does: ask GitHub for the star counts of a few thousand chosen repos, every 1 to 10 minutes.

[Trendshift](https://trendshift.io/weekly) already covers most of the product idea. GitStar is worth building as a real-time systems project with a narrower promise, not as a Trendshift replacement.

## What it does

A repo starts gaining stars unusually fast. Within minutes it appears on a board that everyone has open, at the same moment. Soon after, two lines explain why. A slider shows the board as it was at an earlier minute.

It is a portfolio project. It should show working WebSocket, pub/sub, Kafka and AWS, each with an honest reason to be there.

## Data sources, checked

| Source | What we found | Use |
|---|---|---|
| GitHub Events API | Not usable as the main source. The docs say it is "not built to serve real-time use cases", with delays from 30 seconds to 6 hours. It shows at most 300 events and asks clients to poll once every 60 seconds. | No |
| GH Archive | Broken. 246 to 262 stars an hour, where OpenDigger has 19,555 to 22,017 for the same three hours (about 1%). Others report the same in [issue 326](https://github.com/igrigorik/gharchive.org/issues/326). | No |
| OpenDigger archive | Healthy copy of the same idea, in the same file format. Files arrive 1 to 2 hours late. It had a gap of several days in November, since repaired. | Later, for test data |
| List of who starred a repo | Closed to everyone except repo admins and collaborators since July 2026 ([changelog](https://github.blog/changelog/2026-06-30-upcoming-access-restrictions-to-public-api-endpoints-and-ui-views/)). | No |
| Star history endpoint | Works for any public repo, but only gives totals per day. | Baseline for "is this unusual?" |
| **Star counts through GraphQL** | Works. 100 repos per request, 1 point each, 5,000 points an hour. Counts changed every minute. | **Main source** |
| GitHub search | 30 requests a minute, 1,000 results per query. | Finding new repos |
| Hacker News | The official API says there is no rate limit. Algolia's HN search found a GitHub link posted 5 minutes earlier. | Finding repos, and the "why" |
| GitHub Event Streams | New in November 2026, but pull requests only, with a waitlist. | No |

What we measured on the Events API: 13 polls over 12 minutes gave 3,809 events, of which 220 were stars. GitHub produces roughly 690,000 events an hour, so that is about 3% of them. Typical delay was 5 minutes. Catching everything would need a poll every second or two, which breaks GitHub's 60-second rule.

What we measured on star counts: 500 young repos, every minute for 10 minutes. Between 30 and 45 repos changed each minute. The busiest gained 108 stars in 10 minutes, which matches its 585 to 653 an hour in OpenDigger.

**The real limit is response time, not points.** GitHub allows about 60 seconds of GraphQL work per minute, and 100 repos took 2 to 3 seconds. So the plan is:

- **Hot list:** 500 repos, every minute.
- **Warm list:** 5,000 repos, every 10 minutes.

Together that uses about 25 of the 60 seconds and 600 of the 5,000 points.

**What this misses:** an old repo that suddenly spikes, is not on either list and is not on Hacker News. Accepted for v1.

## Similar sites

| | Trendshift | GitNova | GitStar |
|---|---|---|---|
| Star trends | By day, week, month, year | Every 30 minutes | Every 1 to 10 minutes |
| Hacker News, X, Reddit mentions | Yes, every 10 minutes | Not stated | Hacker News only |
| Says why a repo is rising | Shows the mentions; writes posts about the numbers | No | Two lines per spike |
| Page updates by itself | Not seen | Not stated | Yes |
| Look back | By day | By day | By minute |

OSS Insight, another well-known one, shut down on 4 December 2026. GitHub Trending only has day, week and month views.

Trendshift says it tracks 300,000+ repos. GitStar will not compete on coverage, rankings, topics or search.

**How we use Trendshift:** as a reference for what a useful list row shows (name, stars gained, language, where it was mentioned). Not as a data source: its API is $9 a month, forbids sharing the raw data, and `robots.txt` blocks `/api/`. We also don't copy its design.

## Scope of v1

1. One public page with the top 20 repos by stars gained in the last hour.
2. New spikes and explanations appear without a refresh.
3. Two lines on why, for each spike.
4. A slider to see the board at any earlier minute.
5. A language filter.

**Not in v1:** accounts, alerts, email, X or Reddit, mobile app, weekly or monthly rankings, search, covering all of GitHub.

**It has failed if** it invents reasons, or promotes malware. Both are handled below.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A** | **Poll star counts for a watchlist (recommended)** | Accurate and within the rules. Misses repos not on the list. |
| B | Read the Events API | Sees all of GitHub in theory, about 3% in practice. |
| C | Read OpenDigger's hourly files | Nearly complete, but 1 to 2 hours late, so nothing is live. |

## Architecture

1. **Collector** (Python). Polls the two lists and sends each *changed* count to Kafka. Every 10 minutes it searches for new repos. Every minute it checks Hacker News for GitHub links and adds those repos to the hot list.
2. **Kafka** (Redpanda on a laptop). Topics: `star-counts` and `spikes`, keyed by repo, kept for 7 days.
3. **Spike detector** (Python). Keeps the last hour of counts per repo in a Redis sorted set. Each minute it saves the top 20 to Postgres and publishes it. On a spike it writes to the `spikes` topic and publishes right away.
4. **AI explainer** (Python). Reads `spikes`, fetches the README and Hacker News comments, writes two lines, saves and publishes them. One call takes 20 to 30 seconds, so the spike is shown first and the reason is added later.
5. **Redis pub/sub.** One channel, `live`.
6. **WebSocket servers** (FastAPI, two copies). Each passes `live` messages to its own visitors. On connect, a visitor first gets the current board, so a dropped connection repairs itself.
7. **Web page** (Next.js). Live board and slider. The slider reads `GET /boards?at=<time>` from Postgres.

### Spike rule, first version

A repo spikes when both are true:

- It gained at least 30 stars in the last hour.
- That is at least 5 times its usual hourly rate over the past week, from the star history endpoint.

A repo can spike once every 6 hours. A warm repo that gains 10 stars in an hour moves to the hot list. These numbers are guesses. Milestone 1 exists to tune them.

### Does each tool earn its place?

- **Kafka:** not needed for volume, which is about one message a second. Its real use here is rewinding: change the spike rule, replay the last 7 days, compare. A Postgres table could also do that. Kafka stays because learning it is a goal.
- **Redis pub/sub:** needed as soon as there are two WebSocket servers.
- **WebSocket:** the page sends its language filter and receives updates on one connection. Server-sent events would also work. WebSocket stays because learning it is a goal.
- **Celery:** not used. The Kafka consumers already are the workers.

### Safety

- **Fake stars.** The fast-growing repos in our sample included names like `adobe-substance-3d-sampler-2026` and `phase-one-capture-one-for-nikon`, which look like bait for cracked software. We did not open them. The AI step also returns `suspicious`, and suspicious repos are hidden. A repo is labelled "checking" until that answer arrives.
- **Hostile READMEs.** README and comment text is untrusted. The model gets no tools, must return fixed JSON, and its answer is shown as plain text with a length limit.
- **Invented reasons.** If the sources give no cause, it must say "No clear reason found" and only describe the repo.
- **AI cost.** A daily cap on calls. Over the cap, spikes show without a reason.

## Data model

Postgres:

| Table | Columns |
|---|---|
| `repos` | `id` (GitHub's), `node_id`, `full_name`, `description`, `language`, `created_at`, `tier` (hot or warm), `hn_story_id`, `added_at` |
| `spikes` | `id`, `repo_id`, `detected_at`, `stars_total`, `stars_last_hour`, `why`, `suspicious`, `explained_at` |
| `boards` | `minute` (key), `entries` (JSON, top 20) |

Saving one board per minute is what makes the slider simple: it reads one row. That is 1,440 rows a day.

Redis: `window:<repo_id>` (sorted set, last hour), `cooldown:<repo_id>` (expires after 6 hours), channel `live`.

Kafka: `star-counts` is `{repo_id, stars, at}`. `spikes` is `{spike_id, repo_id, stars_last_hour, at}`.

## Milestones

Evenings are rough guesses at about 2 hours each.

| # | Result you can see | Evenings |
|---|---|---|
| 1 | Collector, Kafka and detector print real spikes in the terminal. Run it for 48 hours. | 6 |
| 2 | A live board in two browser windows, served by two different WebSocket servers | 6 |
| 3 | Two-line reasons, and suspicious repos hidden | 4 |
| 4 | Replay slider | 3 |
| 5 | Running on AWS with a public link | 5 |

About 24 evenings, or 5 weeks at 5 evenings a week.

**Stop and rethink after milestone 1** if 48 hours gives fewer than 5 believable spikes a day, or if most are fake-star repos.

## If time runs short, cut in this order

1. Language filter
2. Hacker News comments (keep the title and link)
3. Slider, replaced by "1 hour ago" and "yesterday" buttons
4. Warm list (hot list only)

Keep live updates, the second WebSocket server and the suspicious check.

## Calls made without asking

- Layout follows Quest-AI: `api/`, `web/`, Docker Compose, pytest, GitHub Actions.
- AI uses the same `LLM_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL` settings.
- GitHub token with no extra permissions, in `.env`.
- AWS v1 is one EC2 machine running Docker Compose. Amazon's managed Kafka is left out to keep the bill small.
- Postgres on host port 5452, since 5432, 5433 and 5442 are taken.

## Not checked yet

- AWS prices
- Gemini's free daily limit against the real number of spikes (known after milestone 1)
- GitHub's terms on showing this data publicly
- Algolia's limit for Hacker News search
