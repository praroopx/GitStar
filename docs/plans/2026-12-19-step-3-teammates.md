# Step 3: teammates, roles, and more than one CRM

**Goal:** An owner invites people by link, each with a role. One person can belong to many CRMs. Postgres itself keeps each CRM's data apart.

**Spec:** [docs/design.md](../design.md), milestone 3 and "Safety".

## Decisions

| Question | Decision | Why |
|---|---|---|
| How are people invited? | A link that works once, for 7 days | The app can't send email yet, and a link works on WhatsApp |
| Roles | **Owner:** everything, plus the team. **Member:** add, change and delete records. **Viewer:** look only | The design's three roles |
| Keeping CRMs apart | Every request for a CRM goes through one function. It checks membership, then switches to a limited database role that can only see that one CRM | A forgotten filter in our code then returns nothing, not someone else's data |
| `person` field | Holds a teammate's ID. The AI may now use it, for example "Assigned to" | Automations in step 5 need it |
| Double click on "Use this" | Each design has its own ID, so saving it twice makes one CRM | One person can now have many |

The app's own database login skips row-level security, so without the limited role the rules would do nothing.

## Rules

- A CRM always has at least one owner.
- Someone removed or demoted loses access on their next click. Invite links they made stop working.
- Only a fingerprint of an invite link is stored. The link is shown once.
- A CRM you don't belong to answers "not found", the same as one that doesn't exist.

## Not in step 3

Emailing invites, renaming or deleting a CRM, accounts with a logo (step 6), live updates (step 4), history of who changed what (step 4).

## Review focus

1. Two people open the same invite link at the same moment: one gets in.
2. Two owners remove each other at the same moment: one owner is left.
3. An invite opened while signed out: sign in or sign up, then land back on it.
4. A teammate leaves, and records still point to them: shown as "Former teammate", and editing the record doesn't wipe it.
5. A viewer calls the API directly: refused.

## Screenshot checklist

Saved in `docs/screenshots/step-3/`, made-up data only.

| # | Screenshot | It proves |
|---|---|---|
| 1 | `01-team.png` | Owner sees people, roles and the invite form |
| 2 | `02-invite-link.png` | The link, with how long it works |
| 3 | `03-join.png` | A new person sees who invited them, to what, and as what |
| 4 | `04-viewer.png` | A viewer sees the board without Add |
| 5 | `05-viewer-record.png` | A viewer can open a record but not change it |
| 6 | `06-person-field.png` | A record assigned to a teammate |
| 7 | `07-switcher.png` | One person with two CRMs |
| 8 | `08-used-link.png` | A used link explains itself |
| 9 | `09-phone-team.png` | Team page at 375 pixels wide |
