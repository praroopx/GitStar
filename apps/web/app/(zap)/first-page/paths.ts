// The shapes of the flat bands that join a phrase to what it became. Each one touches both ends exactly.
export type Box = { l: number; t: number; r: number; b: number }

// From left to right: level as far as `edge`, then a bend to the full height of the other end.
export function across(from: Box, to: Box, edge = from.r) {
  const m = (edge + to.l) / 2
  return `M${from.r - 3} ${from.t}H${edge}C${m} ${from.t} ${m} ${to.t} ${to.l + 1} ${to.t}V${to.b}C${m} ${to.b} ${m} ${from.b} ${edge} ${from.b}H${from.r - 3}Z`
}

export function down(from: Box, to: Box) {
  const m = (from.b + to.t) / 2
  return `M${from.l} ${from.b - 3}V${from.b}C${from.l} ${m} ${to.l} ${m} ${to.l} ${to.t + 1}H${to.r}C${to.r} ${m} ${from.r} ${m} ${from.r} ${from.b}V${from.b - 3}Z`
}

// On a phone other lines sit between a phrase and its result, so the band goes round them, down the side of the screen.
export function around(from: Box, to: Box, side: 'left' | 'right') {
  const out = side === 'right' ? 1 : -1
  const [start, edge] = side === 'right' ? [from.r, to.r] : [from.l, to.l]
  const far = edge + 10 * out
  const round = 8 * out
  // It starts under the result, so a rounded corner there does not leave a gap.
  return `M${start - 3 * out} ${from.t}H${far - round}Q${far} ${from.t} ${far} ${from.t + 8}V${to.b - 8}Q${far} ${to.b} ${far - round} ${to.b}H${edge - round}V${to.t}H${edge}V${from.b}H${start - 3 * out}Z`
}
