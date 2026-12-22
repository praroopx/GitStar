import { type RefObject, useLayoutEffect, useRef } from 'react'

// Everything inside `box` with a data-slide name glides from where it was to where it is now, after each change.
export function useSlide(box: RefObject<HTMLElement | null>) {
  const before = useRef<{ width: number; tops: Map<string, number> }>(undefined)
  useLayoutEffect(() => {
    const rows = [...box.current!.querySelectorAll<HTMLElement>('[data-slide]')]
    const now = { width: box.current!.offsetWidth, tops: new Map(rows.map((row) => [row.dataset.slide!, row.offsetTop])) }
    const old = before.current
    before.current = now
    // A window that was made wider moved them too, but that is no news.
    if (old?.width !== now.width || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    for (const row of rows) {
      const by = (old.tops.get(row.dataset.slide!) ?? row.offsetTop) - row.offsetTop
      if (by) row.animate({ transform: [`translateY(${by}px)`, 'none'] }, { duration: 380, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
    }
  })
}
