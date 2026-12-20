import { type PointerEvent, type RefObject, useEffect, useRef, useState } from 'react'
import { type Carried, glide } from './glide'

const START = 5 // pixels the pointer travels before a press becomes a drag
const EDGE = 72 // pixels from the side of the board where it begins to scroll

// Dragging a card with a mouse or pen. Our own, because the browser's drag shows a faded picture we can't style and
// flies it back after every drop. Fingers scroll the board, so on a touch screen cards move with their Move button.
// `layer` is an empty element for the lifted copy, `board` is what scrolls, and `drop` is called over another stage.
export function useDrag(board: RefObject<HTMLElement | null>, layer: RefObject<HTMLElement | null>, drop: (carried: Carried, stageId: string) => void) {
  const [lifted, setLifted] = useState<string>()
  const [over, setOver] = useState<string>()
  const stop = useRef<() => void>(undefined)
  // A card can change while it is in the air, so the drop uses what is true at the end and not at the start.
  const latest = useRef(drop)
  useEffect(() => void (latest.current = drop))
  useEffect(() => () => stop.current?.(), [])

  function press(event: PointerEvent, card: HTMLElement) {
    if (event.button !== 0 || event.pointerType === 'touch') return
    const id = card.dataset.card!
    const from = { x: event.clientX, y: event.clientY }
    const at = { ...from }
    const box = card.getBoundingClientRect()
    let copy: HTMLElement | undefined
    let stage: string | undefined
    let frame = 0

    function lift() {
      copy = card.cloneNode(true) as HTMLElement
      copy.removeAttribute('data-card')
      copy.querySelectorAll('[id]').forEach((element) => element.removeAttribute('id'))
      Object.assign(copy.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` })
      layer.current!.replaceChildren(copy)
      document.documentElement.style.cursor = 'grabbing'
      setLifted(id)
      follow()
    }

    function follow() {
      copy!.style.translate = `${at.x - from.x}px ${at.y - from.y}px`
      const area = board.current!.getBoundingClientRect()
      const pull = (near: number, far: number) => (near < EDGE ? near - EDGE : far < EDGE ? EDGE - far : 0) / 5
      board.current!.scrollBy(pull(at.x - area.left, area.right - at.x), at.y > area.top ? pull(at.y - area.top - 40, area.bottom - at.y) : 0)
      const now = document.elementFromPoint(at.x, at.y)?.closest<HTMLElement>('[data-stage]')?.dataset.stage
      if (now !== stage) setOver((stage = now))
      frame = requestAnimationFrame(follow)
    }

    function move(event: globalThis.PointerEvent) {
      at.x = event.clientX
      at.y = event.clientY
      // The button was let go where we could not see it, such as in another window.
      if (!event.buttons) end(false)
      else if (!copy && Math.hypot(at.x - from.x, at.y - from.y) >= START) lift()
    }

    function end(dropped: boolean) {
      cancelAnimationFrame(frame)
      watching.abort()
      stop.current = undefined
      if (!copy) return
      const carried = { id, box: copy.getBoundingClientRect() }
      copy.remove()
      document.documentElement.style.cursor = ''
      const home = card.closest<HTMLElement>('[data-stage]')?.dataset.stage
      const rest = () => {
        setLifted(undefined)
        setOver(undefined)
      }
      if (dropped && stage && stage !== home) {
        rest()
        latest.current(carried, stage)
      } else glide(rest, carried)
      // The browser still sends a click for this press, and that must not open the card.
      const swallow = (click: Event) => {
        click.stopPropagation()
        click.preventDefault()
      }
      window.addEventListener('click', swallow, { capture: true, once: true })
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }))
    }

    stop.current?.()
    const watching = new AbortController()
    const { signal } = watching
    window.addEventListener('pointermove', move, { signal })
    window.addEventListener('pointerup', () => end(true), { signal })
    window.addEventListener('pointercancel', () => end(false), { signal })
    window.addEventListener('keydown', (event) => event.key === 'Escape' && end(false), { signal })
    stop.current = () => {
      cancelAnimationFrame(frame)
      watching.abort()
      copy?.remove()
      document.documentElement.style.cursor = ''
    }
  }

  return { lifted, over, press }
}
