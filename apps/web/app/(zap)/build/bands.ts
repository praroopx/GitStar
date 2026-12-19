// The shape of the flat band that joins a phrase to what it became. Both ends touch exactly, so everything lands on whole pixels.
type Box = { l: number; t: number; r: number; b: number }

const px = (v: number) => Math.round(v * devicePixelRatio) / devicePixelRatio

// `from` and `to` can be inside a part that scrolls ([data-clip]). Then the band ends at the edge of that part.
export function band(bench: Element, from: Element, to: Element): string {
  const seen = !from.matches('mark') || inView(from)
  const origin = bench.getBoundingClientRect()
  const box = (el: Element): Box => {
    // A phrase can run over several lines. The band starts at the last one.
    let { left, top, right, bottom } = el.matches('mark') ? [...el.getClientRects()].at(-1)! : el.getBoundingClientRect()
    const clip = el.closest('[data-clip]')?.getBoundingClientRect()
    if (clip) {
      top = Math.min(Math.max(top, clip.top), clip.bottom - 8)
      bottom = Math.max(Math.min(bottom, clip.bottom), top + 8)
    }
    return { l: px(left - origin.left), t: px(top - origin.top), r: px(right - origin.left), b: px(bottom - origin.top) }
  }
  const [a, b] = [box(from), box(to)]
  const phrase = from.matches('mark')
  const sheet = box(from.closest('[data-clip]') ?? from)
  if (phrase) a.t = a.b - 5 // a thread under the rest of the line, not a highlight over it

  if (b.l >= sheet.r) {
    // Level to the edge of the sheet, then bend.
    const e = sheet.r
    const m = (e + b.l) / 2
    const start = phrase && seen ? a.r - 3 : e - 1
    return `M${start} ${a.t}L${e} ${a.t}C${m} ${a.t} ${m} ${b.t} ${b.l + 1} ${b.t}V${b.b}C${m} ${b.b} ${m} ${a.b} ${e} ${a.b}L${start} ${a.b}Z`
  }
  if (phrase) {
    // On a phone: under the line to the left edge, down beside the text so it covers no words, then open up.
    const m = (sheet.b + b.t) / 2
    const w = sheet.l + 6
    if (!seen) return `M${sheet.l} ${sheet.b - 1}L${b.l} ${b.t + 1}H${b.r}C${b.r} ${m} ${w} ${m} ${w} ${sheet.b - 1}Z`
    return `M${a.r - 3} ${a.t}H${sheet.l}V${sheet.b}L${b.l} ${b.t + 1}H${b.r}C${b.r} ${m} ${w} ${m} ${w} ${sheet.b}V${a.b}H${a.r - 3}Z`
  }
  // Other things are in between: go round them as a thread down the edge.
  const things = box(to.closest('[data-things]') ?? to)
  const w = b.l + 6
  const m = (a.b + things.t) / 2
  return `M${a.l} ${a.b - 1}V${b.t + 1}H${w}V${things.t}C${w} ${m} ${a.r} ${m} ${a.r} ${a.b - 1}Z`
}

// A phrase that is scrolled away gets no line under it. The band then starts at the edge of the sheet.
function inView(phrase: Element) {
  const line = [...phrase.getClientRects()].at(-1)!
  const clip = phrase.closest('[data-clip]')?.getBoundingClientRect()
  return !clip || (line.bottom <= clip.bottom && line.bottom >= clip.top + 8)
}
