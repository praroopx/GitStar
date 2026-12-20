# Step 6: automations

**Goal:** An owner sets a rule once, such as "when a lead sits in Follow Up for 3 days, email the person who has it", and it then happens by itself. This is for the most common loss: a lead nobody called back.

## A rule: one "when", one "then"

| When | Then |
|---|---|
| A new lead comes in (added by hand or from the website) | Give it to a teammate |
| A lead moves to a stage | Email a teammate, or whoever has the lead |
| Nobody changed a lead for N days, in one stage or in any | Call a web address |

Any "when" goes with any "then". A rule is for one kind of lead. Owners make and change rules, everyone on the team can see them and what they did.

## How it runs

```
Kafka: record-events ──> automations (its own reader) ──> is there a rule for this? ──> a run, waiting
every minute ──────────> leads that nobody changed for N days ────────────────────────> a run, waiting
                                                                                          │
                                                               the worker does it, and notes what happened
```

## Decisions

| Question | Decision | Why |
|---|---|---|
| Can a rule run twice for one event? | No. A run is unique for a rule, a lead and an event | Kafka can send an event twice |
| What if email is down? | It tries again after 1, 5, 25 and 125 minutes, then says it failed | Nothing is dropped in silence |
| 300 leads at once? | One email with a list, never one email for each lead | Nobody reads 300 emails |
| When does "nobody changed it" begin? | At the last change by a person, or when the rule was switched on, whichever is later. It fires once, and again only after a new change | Switching on a rule must not send a flood about old leads |
| Can rules set each other off without end? | No. No action moves a lead, and what a rule does is not counted as a change by a person | Keeps it simple to understand |
| A new lead that already has someone? | It stays with that person | The rule fills a gap, it doesn't take leads away |
| Who can get email? | Only people on the team at that moment. At most 200 emails a day for one CRM. After that they wait, and go out together in one email | It can't be used to send spam, and no lead is forgotten |
| What if one CRM has thousands of leads waiting? | CRMs take turns, and four rules are worked on at the same time | One slow web address must not hold up everyone |
| Where may a web address point? | Only to public https addresses. The address is looked up, checked, and then that exact address is called. Other servers it points on to are not followed | Otherwise a rule could reach our own machines |
| What is sent to a web address? | The lead with readable names, as JSON | It works with tools such as Zapier and Google Apps Script |
| Email service | Any, through `SMTP_URL`. On your own computer, Mailpit catches every email and shows it at http://localhost:8452 | No account needed to build and try it |

## Done when

1. A lead from the public website is given to a teammate by itself, and everyone sees that live.
2. A lead moved to a chosen stage sends an email with the name, the phone number and a link.
3. A lead nobody changed for N days sends one email, and not again the next day.
4. A web address gets the lead, and an address inside our own network is refused.
5. The page shows each rule as a sentence, can switch it off, and says what it did and what went wrong.

## Not in this step

More than one condition or action in a rule, WhatsApp and SMS (they need a paid service), emails to customers, rules the AI suggests, and own email texts.
