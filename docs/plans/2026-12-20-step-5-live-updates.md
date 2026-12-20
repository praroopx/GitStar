# Step 5: live updates

**Goal:** Two people look at the same board in two browsers, connected to two different servers. One moves a card, and the other sees it move at once. The same goes for a new lead from the website, a changed field and a deleted lead.

**Smaller way, not taken:** one server and Postgres `LISTEN/NOTIFY` would do this at today's size, without Redis or Kafka. Both are here because learning them is a goal, and step 6 needs Kafka's separate readers.

## How a change travels

```
save ──> Postgres: the record and its event, in one transaction (a trigger, so no change can be forgotten)
           │ relay: reads events that were not sent yet
           ▼
         Kafka: record-events ──> fan-out ──> Redis: crm:<id> ──> every WebSocket server with someone on that board
                                                                    │ loads the lead from Postgres, checks who may still see it
                                                                    ▼
                                                                  browsers
```

## Decisions

| Question | Decision | Why |
|---|---|---|
| What travels through Kafka and Redis? | Only ids: which CRM, which list, which lead | No names or phone numbers outside Postgres. And the newest state is always sent, so order and repeats don't matter |
| What does an event keep? | Who, when, what kind of change, which lead. Not the old and new values | Nothing reads them yet, and a deleted lead should not live on in a log. Step 6 adds what automations need |
| Who may listen? | The sign-in cookie, the page's address and the team are checked when a browser connects. The sign-in and the team are checked again for every change | Someone who is removed or signs out gets nothing more |
| What if a part is down? | Saving always works. Events wait in Postgres and are sent later | Live is an extra, never a reason that work is lost |
| What if a browser was away? | On every (re)connect it loads the list again | It can't miss a change, however long it was gone |
| Your own move and someone else's at the same time? | While your move is being saved, news about that card waits. Then the newest state wins | No card jumps back and forth |
| Kafka client | `@platformatic/kafka` | Tested here on Bun 1.4.5 through a Kafka restart. `kafkajs` has had no release since February 2023 |
| Redis client | `ioredis` | Bun's own client never listened again after Redis restarted |

## Done when

1. Two browsers on two WebSocket servers see the same card move, with a picture of both.
2. A form on the public website puts a lead on an open board without a reload.
3. A removed teammate, someone signed out, a stranger and another website get nothing.
4. Restarting Redis, Kafka or a WebSocket server loses no change.
5. With Kafka and Redis off, the app works as before.

## Not in this step

Live updates on the Website and Team pages, seeing who else is looking, activity history as a page, and a form that updates while you have it open (two people changing different fields still both keep their change).
