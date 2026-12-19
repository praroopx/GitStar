'use client'

import { useEffect, useRef, useState } from 'react'
import css from './first-page.module.css'
import { across, around, type Box, down } from './paths'

type Band = { kind: string; d: string }

// Put it last in a box with position: relative. It joins every [data-to="id"] in that box to the element with that id, in the same colour.
export function Bands() {
  const svg = useRef<SVGSVGElement>(null)
  const [bands, setBands] = useState<Band[]>([])

  useEffect(() => {
    const bench = svg.current!.parentElement!
    const draw = () => setBands(measure(bench, svg.current!.getBoundingClientRect()))
    const watch = new ResizeObserver(draw)
    watch.observe(bench)
    // When something above grows, the bench moves and lands on other pixels.
    watch.observe(document.body)
    for (const part of bench.querySelectorAll('[data-to], [id]')) watch.observe(part)
    // Late fonts move words without changing the size of anything.
    document.fonts.addEventListener('loadingdone', draw)
    return () => {
      watch.disconnect()
      document.fonts.removeEventListener('loadingdone', draw)
    }
  }, [])

  return (
    <svg ref={svg} className={css.bands} aria-hidden="true">
      {bands.map(({ kind, d }, i) => (
        <path key={i} className={kind} d={d} />
      ))}
    </svg>
  )
}

// The origin is the drawing's own corner, because a border on the bench moves it.
function measure(bench: Element, origin: DOMRect): Band[] {
  // Blocks are painted on whole pixels, so the bands must land there too.
  const px = (n: number) => Math.round(n * devicePixelRatio) / devicePixelRatio
  const box = ({ left, top, right, bottom }: DOMRect): Box => ({
    l: px(left) - px(origin.left),
    t: px(top) - px(origin.top),
    r: px(right) - px(origin.left),
    b: px(bottom) - px(origin.top),
  })
  const sides: string[] = []

  return [...bench.querySelectorAll<HTMLElement>('[data-to]')].flatMap((from) => {
    const to = document.getElementById(from.dataset.to!)
    const last = [...from.getClientRects()].at(-1)
    if (!to || !last) return []
    const kind = [...from.classList].find((name) => name.startsWith('kind-'))!
    const a = box(last)
    const b = box(to.getBoundingClientRect())
    const phrase = from.localName === 'mark'
    if (phrase) a.t = a.b - 5 // a thread under the rest of the line, not a highlight over it
    if (b.l >= a.r - 2) return { kind, d: across(a, b, phrase ? box(from.closest('blockquote')!.getBoundingClientRect()).r : a.r) }
    if (!phrase) return { kind, d: down(a, b) }
    // One side of the screen for each colour. A third would have to cross the others, so it keeps only its colour.
    if (!sides.includes(kind)) sides.push(kind)
    const side = (['right', 'left'] as const)[sides.indexOf(kind)]
    return side ? { kind, d: around(a, b, side) } : []
  })
}
