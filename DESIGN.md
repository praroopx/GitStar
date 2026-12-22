# Zapfront design: Street and Frost

**Outside is a painted shop street. Inside is the frosted glass behind the counter.** Customers see the shop front. The owner works behind the counter. The name already says it: Zap*front*. A shutter rolls up when a shop opens, and that is the one big movement of the product.

| | Outside: Street | Inside: Frost |
|---|---|---|
| Pages | first page, sign in, sign up, join, not found, `/design` | `/new`, `/build`, `/w/…` |
| Look | flat painted colour, wide heavy letters, awnings, shutters | ice, white, black ink, glass |
| Tokens | `.street` in `street.css` | `:root` in `look.css` |
| Movement | the shutter, once on a page | short feedback only |

Both use the same token names, such as `--ink` and `--primary`, with other values. So nothing frosted goes inside an element with the class `street`. Customers' websites (`apps/web/app/s`) have their own three styles and use neither.

See it all, with live colours, at `/design`.

## Street

Asked for by the owner on 2026-12-22. Put the class `street` on the outermost element, and `dark` on every dark field, so ink turns light there.

### Colours

| Token | Hex | Job |
|---|---|---|
| `--marigold` | `#ffb71b` | the first wall, and the letters on our signs |
| `--bottle` | `#0c5a4a` | signboards, headings on light walls, quiet buttons |
| `--hibiscus` | `#cf2149` | the one main action of a screen, and nothing else |
| `--rose` | `#f4a7b9` | second wall |
| `--sky` | `#9fd6e6` | third wall |
| `--whitewash` | `#f7faf8` | paper: forms and reading |
| `--night` | `#0b2b2a` | after closing time: rules, the end of a page |
| `--ink` | `#16241d` | text on every light wall |

Beside them: `--marigold-pale` (the whole business, no kind of lead), `--bottle-deep` and `--hibiscus-deep` (a button under the pointer), `--steel`, `--steel-shade` and `--steel-line` (shutters), `--soft` (text that comes second), `--sheet` (a form on a wall), `--bad` (a mistake).

Text that reads well, 4.5:1 or more: ink on marigold, rose, sky and whitewash. Whitewash on bottle, hibiscus, night and ink. Marigold on night, bottle and ink. Never white on marigold, rose or sky.

Each kind of lead has one colour too: `kindClass(index)` in `kinds.ts`. Hibiscus is not one of them.

### Letters

One typeface, Anek Latin. A sign is width 125 and weight 800 (`painted`). A heading is width 118 and weight 800. A small heading is weight 650. Text is width 100 and weight 400.

### Parts

Import them from `street/street.tsx`. Never draw them again.

- **Sign:** bottle, with marigold letters in `painted`. It stands on top of a shop.
- **Awning:** `<Awning a="rose" />`, between the sign and the shop. One scallop for each stripe. Half of it hangs over what is below.
- **Shutter:** put it last in an element with the class `opening`. With `open` it rolls up once. Down means shut: a page that is not there, a website that is not published, the end of a page.
- **Bands:** `first-page/bands.tsx`. They join the owner's words to what the words became, in the same colour. Flat, and they touch both ends exactly. On a phone they run down.
- **Buttons:** `.btn`. Hibiscus for the main action, bottle for the others, underlined words for what matters least.
- **Fields:** the label stays above. A mistake is written next to its field.

### Movement

- Only `transform`, `opacity` and `clip-path`. Ease-out `cubic-bezier(0.16, 1, 0.3, 1)`. The shutter has its own curve, `--roll`.
- The page behind a shutter is always there, so nobody waits for it, and without JavaScript nothing is hidden.
- Everything else is small and shows what happened: a lead flies from a form into its list.
- With `prefers-reduced-motion` things are simply where they end up.

### Never, outside

Cream with terracotta, purple, gradients on fields, glow, hard offset shadows, small labels above headings, 01/02/03, rows of icon cards, pill badges, sparkles or stars, glass (that is for inside), pictures of a street instead of a working page, invented customers or numbers.

## Frost

White and black, like frosted glass. Asked for by the owner on 2026-12-19, for every page inside.

### Rules

1. Ice, white and black ink. No colours.
2. Cold light lies behind every page (`.air`). On it, panels are tinted glass, and cards are white and lifted.
3. Black is for one thing at a time: the main button, what is open or happening now, today.
4. Fine diagonal lines mean "waiting" or "not there": a place to drop a card, an empty list, a topic nobody wrote about yet, the forms of a website that is not published, what it can't do.
5. Blur only where something really passes behind the glass: menus, the lead page, stage names, bars that stay in view.
6. One typeface, Anek. Importance comes from size and weight. Labels in normal sentence case.
7. Icons always have their name under them.
8. Always light, like the picture the owner chose. A dark version of the CRM is ready: `color-scheme` in `look.css`. Look at the other pages before you turn it on.

### Before a CRM: describing, the build

A phrase the owner wrote keeps its shade all the way: into the form on their website and on into the right list in their CRM.

- Each kind of lead has one shade, from black through steel to ice: `kindClass(index)` in `kinds.ts`.
- When something came from the owner's words, show those exact words in quotes and join them to the result with a flat band in the same shade. Never reword inside quotes.
- Bands are flat and touch both ends exactly: no gradient, no shadow. On a phone they run down instead of across.
- The full shade is live now. The pale one is done or waiting.
- Show the work in plain verbs: Found a mistake, Fixed, Checked, Waited, Can't do.

### Inside a CRM

One kind is open at a time, so kinds have no shades there. Their letters and names tell them apart. Every count sits in the same small pale tile. A pale tile in the calendar is a day with leads, and a click shows only those.

### Never, inside

Purple, neon, glow, pill badges above headings, small uppercase labels, 01/02/03 sections, rows of identical icon cards, emoji, spinners, invented customers or numbers.

## Where things are

- Street: colours in `street.css`, awning and shutter in `street/`, one shop front as a page in `frame.tsx` (`Shop`, `ShutShop`), the reset and the buttons in `first-page/first-page.module.css`.
- Frost: colours, shades, type sizes and fonts in `look.css`. The window around a CRM in `desk.tsx`. Clock and calendar in `board/planner.tsx`.
- `/design`: `design/`. What each colour is for is in `design/paints.ts`. A test fails when a colour in the two style files is not on the page.
- The name: `BRAND` in `app/brand.ts`. Page styles are CSS modules next to the page.
