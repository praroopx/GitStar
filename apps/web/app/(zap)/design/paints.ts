// What each colour is for. The colours themselves are only in street.css and look.css: the page reads them there.
export type Paint = { token: string; name: string; job: string; on?: string; texts?: Text[] }
type Text = [token: string, name: string]

const onWalls: Text[] = [['ink', 'Ink'], ['white', 'White'], ['green', 'Green']]

export const walls: Paint[] = [
  { token: 'green', name: 'Green', job: 'The one colour. The main button, the signs and the awnings.', on: 'white' },
  { token: 'mint', name: 'Mint', job: 'The same green, lighter. The second kind of lead, and what has just changed.' },
  { token: 'mist', name: 'Mist', job: 'Lighter again. A shop wall, and a window with the light on.' },
  { token: 'shade', name: 'Shade', job: 'Every second section, so you see where one ends.' },
  { token: 'white', name: 'White', job: 'The page itself, and every form.' },
  { token: 'night', name: 'Night', job: 'After closing time: the rules, and the end of a page.', on: 'white' },
  { token: 'ink', name: 'Ink', job: 'All text on a light wall.', on: 'white' },
].map((paint) => ({ ...paint, texts: onWalls.filter(([token]) => token !== paint.token) }))

export const mixed: Paint[] = [
  { token: 'green-deep', name: 'Deep green', job: 'The main button under the pointer' },
  { token: 'soft', name: 'Soft ink', job: 'Text that comes second, and the edge of a field' },
  { token: 'bad', name: 'Wrong', job: 'A sentence about a mistake, next to its field' },
  { token: 'steel', name: 'Steel', job: 'The face of a shutter slat' },
  { token: 'steel-shade', name: 'Steel in shade', job: 'The underside of a slat' },
  { token: 'steel-line', name: 'Steel gap', job: 'The gap between two slats' },
]

const onIce: Text[] = [['ink', 'Ink'], ['soft', 'Soft ink']]

export const ices: Paint[] = [
  { token: 'ink', name: 'Ink', job: 'Text, the main button, and what is open or happening now', texts: [['on-primary', 'White']] },
  { token: 'press', name: 'Lifted ink', job: 'The main button under the pointer', texts: [['on-primary', 'White']] },
  { token: 'soft', name: 'Soft ink', job: 'Text that comes second', texts: [['on-primary', 'White']] },
  { token: 'bad', name: 'Wrong', job: 'A mistake, or something that deletes', texts: [['on-bad', 'White']] },
  { token: 'sheet', name: 'Sheet', job: 'Where you write', texts: onIce },
  { token: 'air', name: 'Cold light', job: 'Lies behind every page, from here', texts: onIce },
  { token: 'air-end', name: 'Cold light, far end', job: 'to here', texts: onIce },
  { token: 'ground', name: 'Ground', job: 'Behind everything, at the edges', texts: onIce },
  { token: 'whole', name: 'Whole', job: 'About the whole business, not one kind of lead', texts: onIce },
]
