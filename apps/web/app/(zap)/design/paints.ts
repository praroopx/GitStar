// What each colour is for. The colours themselves are only in street.css and look.css: the page reads them there.
export type Paint = { token: string; name: string; job: string; on?: string; texts?: Text[] }
type Text = [token: string, name: string]

const onWalls: Text[] = [['ink', 'Ink'], ['whitewash', 'Whitewash'], ['marigold', 'Marigold']]

export const walls: Paint[] = [
  { token: 'marigold', name: 'Marigold', job: 'The first wall you see, and the letters on our signs.' },
  { token: 'bottle', name: 'Bottle', job: 'Signboards, headings on light walls, and quiet buttons.', on: 'whitewash' },
  { token: 'rose', name: 'Rose', job: 'The second wall.' },
  { token: 'sky', name: 'Sky', job: 'The third wall.' },
  { token: 'whitewash', name: 'Whitewash', job: 'Paper: for forms and for reading.' },
  { token: 'night', name: 'Night', job: 'After closing time: rules, and the end of a page.', on: 'whitewash' },
  { token: 'ink', name: 'Ink', job: 'Text on every light wall.', on: 'whitewash' },
  { token: 'hibiscus', name: 'Hibiscus', job: 'The one main action of a screen, and nothing else.', on: 'whitewash' },
].map((paint) => ({ ...paint, texts: onWalls.filter(([token]) => token !== paint.token) }))

export const mixed: Paint[] = [
  { token: 'marigold-pale', name: 'Pale marigold', job: 'About the whole business, not one kind of lead' },
  { token: 'bottle-deep', name: 'Deep bottle', job: 'A quiet button under the pointer' },
  { token: 'hibiscus-deep', name: 'Deep hibiscus', job: 'The main button under the pointer' },
  { token: 'bad', name: 'Wrong', job: 'A sentence about a mistake, next to its field' },
  { token: 'soft', name: 'Soft ink', job: 'Text that comes second, and the edge of a field' },
  { token: 'sheet', name: 'Sheet', job: 'A form or a list on a wall' },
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
