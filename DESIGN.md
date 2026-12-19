# Zapfront design

Two looks. **Frost** is for everything inside a CRM (`/w/...`): where the owner works every day. **Workshop** is for the pages before that: first page, sign in, describing the business and the build.

## Frost: inside a CRM

Asked for by the owner on 2026-12-19: white and black, like frosted glass.

1. Ice, white and black ink. No colour means anything here: kinds of leads have their letters and their name.
2. One glass window on cold light. Inside it, panels are tinted glass and cards are white and lifted.
3. Black is for one thing at a time: the main button, the open kind, the open stage on a phone, today.
4. Fine diagonal lines mean "waiting": a place to drop a card, an empty list, the forms of a website that is not published.
5. Every count sits in the same small pale tile. A pale tile in the calendar is a day with leads, and a click shows only those.
6. Icons always have their name under them.
7. Blur only where something really passes behind the glass: menus, the lead page, stage names, the bar on a phone.
8. Always light, like the picture the owner chose. A dark version is ready: remove the `color-scheme` rule in `desk.module.css` and it follows the device.

Tokens and rules: `desk.module.css`. The window: `desk.tsx`. Clock and calendar: `board/planner.tsx`.

## Workshop: before a CRM

For the other pages of ours (`apps/web/app/(zap)`). Customers' websites (`apps/web/app/s`) have their own three styles and never use this.

**The idea:** a phrase the owner wrote keeps its colour all the way through, into the form on their website and on into the right list in their CRM.

### Rules

1. Colour means a kind of lead, and nothing else. Main buttons are ink, never a kind's colour.
2. Full colour is live or selected now. The pale version is done or waiting.
3. When something came from the owner's words, show those exact words in quotes and join them to the result with a flat band in the same colour. Never reword inside quotes.
4. Bands are flat and touch both ends exactly: no gradient, no shadow. On a phone they run down instead of across.
5. Sheets are white on a pale green-grey ground, with 6 px corners. Thin lines between rows, not cards inside cards.
6. One typeface, Anek. Importance comes from size, weight and width. Labels in normal sentence case.
7. Show the work in plain verbs: Found a mistake, Fixed, Checked, Waited, Can't do.

### Never

In Workshop: purple, gradients, glass, glow, pill badges above headings, small uppercase labels, 01/02/03 sections, rows of identical icon cards, emoji, spinners, invented customers or numbers.

### Where things are

Colours, type sizes and fonts: `app/(zap)/look.css`. A kind's colour: `kindClass(index)` in `kinds.ts`. The name: `BRAND` in `app/brand.ts`. Page styles are CSS modules next to the page.
