# Zapfront design: the Workshop look

For our own pages (`apps/web/app/(zap)`). Customers' websites (`apps/web/app/s`) have their own three styles and never use this.

**The idea:** a phrase the owner wrote keeps its colour all the way through, into the form on their website and on into the right list in their CRM.

## Rules

1. Colour means a kind of lead, and nothing else. Main buttons are ink, never a kind's colour.
2. Full colour is live or selected now. The pale version is done or waiting.
3. When something came from the owner's words, show those exact words in quotes and join them to the result with a flat band in the same colour. Never reword inside quotes.
4. Bands are flat and touch both ends exactly: no gradient, no shadow. On a phone they run down instead of across.
5. Sheets are white on a pale green-grey ground, with 6 px corners. Thin lines between rows, not cards inside cards.
6. One typeface, Anek. Importance comes from size, weight and width. Labels in normal sentence case.
7. Show the work in plain verbs: Found a mistake, Fixed, Checked, Waited, Can't do.

## Never

Purple, gradients, glass, glow, pill badges above headings, small uppercase labels, 01/02/03 sections, rows of identical icon cards, emoji, spinners, invented customers or numbers.

## Where things are

Colours, type sizes and fonts: `app/(zap)/look.css`. A kind's colour: `kindClass(index)` in `kinds.ts`. The name: `BRAND` in `app/brand.ts`. Page styles are CSS modules next to the page.
