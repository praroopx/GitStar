# Zapfront design: Street and Frost

**Outside is a shop front in white and one green. Inside is the frosted glass behind the counter.** Customers see the shop front. The owner works behind the counter. The name already says it: Zap*front*. A shutter rolls up when a shop opens, and that is the one big movement of the product.

| | Outside: Street | Inside: Frost |
|---|---|---|
| Pages | first page, sign in, sign up, join, not found, `/privacy`, `/report`, `/design` | `/new`, `/build`, `/w/…` |
| Look | white, black, one green, an awning and a shutter | ice, white, black ink, glass |
| Letters | Instrument Sans | Anek Latin |
| Tokens | `.street` in `street.css` | `:root` in `look.css` |
| Movement | the shutter once, and small ones that explain | short feedback only |

Both use the same token names, such as `--ink` and `--primary`, with other values. So nothing frosted goes inside an element with the class `street`. Customers' websites (`apps/web/app/s`) have their own three styles and use neither.

See it all, with live colours, at `/design`.

## Street

Chosen by the owner on 2026-12-22, after a first version had too many colours. Put the class `street` on the outermost element, and `dark` on every green or night field: ink turns white there, and the button turns over.

### Colours

| Token | Hex | Job |
|---|---|---|
| `--green` | `#0c5a4a` | the one colour: main button, signs, awnings |
| `--mint` | `#a9cdc0` | the same green, lighter: second kind of lead, what has just changed |
| `--mist` | `#dfeae6` | a shop wall, a window with the light on |
| `--shade` | `#f1f5f3` | every second section |
| `--white` | `#ffffff` | the page and every form |
| `--night` | `#0b2b2a` | after closing time: rules, the end of a page |
| `--ink` | `#16241d` | all text on a light wall |

Beside them: `--green-deep` (the button under the pointer), `--steel`, `--steel-shade` and `--steel-line` (shutters), `--soft` (text that comes second), `--bad` (a mistake).

There is no second colour. When two things must be told apart, use another tone of the green. Each kind of lead has one: `kindClass(index)` in `kinds.ts`.

Text that reads well, 4.5:1 or more: ink or green on white, shade and mist, ink on mint, white on green and night. Never white on mint, mist or shade.

### Letters

One typeface, Instrument Sans, in two weights: 600 for headings, names and buttons, 400 for reading. Big letters stand close: tracking -0.04em. The class `painted` is for signs and section headings. Hindi falls back to Anek and the device. Every outside page has `<Letters />` once, so the font is there before the first words.

### Parts

Import them from `street/street.tsx`. Never draw them again.

- **Sign:** green, with white letters in `painted`. It stands on top of a shop.
- **Awning:** `<Awning />`, green and white. On a green sign, `<Awning a="mint" />`. Whole stripes only. Half of it hangs over what is below.
- **Shutter:** put it last in an element with the class `opening`. With `open` it rolls up once. Down means shut: a page that is not there, a website that is not published, the end of a page.
- **Bands:** `first-page/bands.tsx`. They join the owner's words to what the words became, in the same tone. Flat, and they touch both ends exactly. On a phone they run down.
- **Buttons:** `.btn` for the action, underlined words for what matters less.
- **Fields:** the label stays above. A mistake is written next to its field.

### Movement

One idea: words go in, a working shop comes out. Every movement shows a part of that.

1. **Opening, once.** The headline comes up, the shutter rolls up, the bands run from the words to the website to the CRM, and then a lead travels from each form into its list. Whoever touches the example takes over.
2. **While you scroll.** Bands run from the words to the result. The street of shops goes by. The windows light up one after the other. The last shutter comes down.
3. **When you do something.** A lead flies from the form into the board. A change is painted where it happened. The shutter lifts a little when you point at a shop's door.

- Only `transform`, `opacity`, `clip-path`, and `filter` for the windows. Ease-out `cubic-bezier(0.16, 1, 0.3, 1)`. The shutter has its own curve, `--roll`.
- The page behind a shutter is always there, so nobody waits for it. Movement with the scroll is behind `@supports (animation-timeline: view())`: other browsers show the end of it.
- With `prefers-reduced-motion` things are simply where they end up, and nothing plays by itself.
- The same entrance on every section is not movement, it is a habit. Don't add it.

### Never, outside

A second colour, cream with terracotta, purple, gradients on a wall, glow, hard offset shadows, small labels above headings, 01/02/03, rows of icon cards, pill badges, sparkles or stars, glass (that is for inside), pictures of a street instead of a working page, invented customers or numbers.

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
