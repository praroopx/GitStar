'use client'

import { useEffect, useRef } from 'react'
import css from './board.module.css'

type Props = {
  name: string
  stages: { id: string; name: string }[]
  current: string | null
  from: DOMRect
  onPick: (stageId: string) => void
  onClose: () => void
}

// Moves a card without dragging it. A sheet at the bottom of a phone, a small menu beside the button elsewhere.
export function MoveMenu({ name, stages, current, from, onPick, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const menu = dialog.current!
    menu.showModal()
    const { width, height } = menu.getBoundingClientRect()
    menu.style.setProperty('--x', `${Math.max(8, Math.min(from.right - width, window.innerWidth - width - 8))}px`)
    menu.style.setProperty('--y', `${Math.max(8, Math.min(from.bottom + 4, window.innerHeight - height - 8))}px`)
  }, [from])

  return (
    // The menu has no padding, so a click on the dialog itself is a click outside.
    <dialog ref={dialog} className={css.menu} aria-labelledby="move-title" onClose={onClose} onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}>
      <h2 id="move-title">
        <span>Move {name} to</span>
      </h2>
      <ul role="list">
        {stages.map((stage) => (
          <li key={stage.id}>
            <button
              type="button"
              disabled={stage.id === current}
              onClick={() => {
                dialog.current!.close()
                onPick(stage.id)
              }}
            >
              <span>{stage.name}</span>
              {stage.id === current && <small>Here now</small>}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className={css.cancel} onClick={() => dialog.current!.close()}>
        Cancel
      </button>
    </dialog>
  )
}
