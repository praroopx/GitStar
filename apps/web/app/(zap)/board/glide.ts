import { flushSync } from 'react-dom'

// A card that changes stage. With `box`, it was let go there and slides from that place.
export type Carried = { id: string; box?: DOMRect }

const visible = (box: DOMRect) => box.width > 0 && box.bottom > 0 && box.top < window.innerHeight

// Makes a change to the board and lets every card slide from where it was to where it is now.
export function glide(change: () => void, carried?: Carried) {
  const cards = () => document.querySelectorAll<HTMLElement>('[data-card]')
  const before = new Map([...cards()].map((card) => [card.dataset.card, card.getBoundingClientRect()]))
  if (carried?.box) before.set(carried.id, carried.box)
  flushSync(change)
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  for (const card of cards()) {
    const from = before.get(card.dataset.card)
    const to = card.getBoundingClientRect()
    const x = (from?.left ?? 0) - to.left
    const y = (from?.top ?? 0) - to.top
    if (!from || (!x && !y) || !visible(to) || !visible(from)) continue
    const own = card.dataset.card === carried?.id
    card.animate([{ transform: `translate(${x}px, ${y}px)`, zIndex: own ? 4 : 1 }, { transform: 'none', zIndex: own ? 4 : 1 }], {
      duration: 280,
      easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
    })
  }
}
