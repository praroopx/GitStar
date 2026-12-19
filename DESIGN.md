# Zapfront design: Frost

White and black, like frosted glass. Asked for by the owner on 2026-12-19, for every page of ours (`apps/web/app/(zap)`). Customers' websites (`apps/web/app/s`) have their own three styles and never use this.

## Rules

1. Ice, white and black ink. No colours.
2. Cold light lies behind every page (`.air`). On it, panels are tinted glass, and cards are white and lifted.
3. Black is for one thing at a time: the main button, what is open or happening now, today.
4. Fine diagonal lines mean "waiting" or "not there": a place to drop a card, an empty list, a topic nobody wrote about yet, the forms of a website that is not published, what it can't do.
5. Blur only where something really passes behind the glass: menus, the lead page, stage names, bars that stay in view.
6. One typeface, Anek. Importance comes from size and weight. Labels in normal sentence case.
7. Icons always have their name under them.
8. Always light, like the picture the owner chose. A dark version of the CRM is ready: `color-scheme` in `look.css`. Look at the other pages before you turn it on.

## Before a CRM: first page, sign in, describing, the build

A phrase the owner wrote keeps its shade all the way: into the form on their website and on into the right list in their CRM.

- Each kind of lead has one shade, from black through steel to ice: `kindClass(index)` in `kinds.ts`.
- When something came from the owner's words, show those exact words in quotes and join them to the result with a flat band in the same shade. Never reword inside quotes.
- Bands are flat and touch both ends exactly: no gradient, no shadow. On a phone they run down instead of across.
- The full shade is live now. The pale one is done or waiting.
- Show the work in plain verbs: Found a mistake, Fixed, Checked, Waited, Can't do.

## Inside a CRM

One kind is open at a time, so kinds have no shades there. Their letters and names tell them apart. Every count sits in the same small pale tile. A pale tile in the calendar is a day with leads, and a click shows only those.

## Never

Purple, neon, glow, pill badges above headings, small uppercase labels, 01/02/03 sections, rows of identical icon cards, emoji, spinners, invented customers or numbers.

## Where things are

Colours, shades, type sizes and fonts: `look.css`. The window around a CRM: `desk.tsx`. Clock and calendar: `board/planner.tsx`. The name: `BRAND` in `app/brand.ts`. Page styles are CSS modules next to the page.
