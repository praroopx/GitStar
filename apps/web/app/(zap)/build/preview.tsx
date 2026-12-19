'use client'

import { useEffect, useRef, useState } from 'react'
import base from './base.module.css'
import css from './result.module.css'

const widths = { Laptop: 1280, Phone: 390 }
type Size = keyof typeof widths

// The real website in a frame as wide as a real screen, drawn smaller if there is no room for it.
export function Preview({ id, title }: { id: string; title: string }) {
  const desk = useRef<HTMLDivElement>(null)
  // Not set until we know the screen. Until then, and without scripts, the website simply takes the width there is.
  const [size, setSize] = useState<Size>()
  const [room, setRoom] = useState(0)

  useEffect(() => {
    setSize(window.matchMedia('(max-width: 860px)').matches ? 'Phone' : 'Laptop')
    const sizes = new ResizeObserver(([entry]) => setRoom(entry!.contentRect.width))
    sizes.observe(desk.current!)
    return () => sizes.disconnect()
  }, [])

  const scale = size && room ? Math.min(1, room / widths[size]) : 1
  return (
    <section aria-labelledby="site">
      <div className={css.say}>
        <h2 id="site">Your website</h2>
        <p>
          Only you can see it. You publish it later, from your CRM.{' '}
          <a href={`/preview/${id}`} target="_blank">
            Open it on its own<span className={base.hidden}> in a new tab</span>
          </a>
        </p>
        <div className={css.sizes} role="group" aria-label="Size of the preview">
          {(Object.keys(widths) as Size[]).map((name) => (
            <button key={name} type="button" aria-pressed={size === name} onClick={() => setSize(name)}>
              {name}
            </button>
          ))}
        </div>
      </div>
      <div className={css.desk} ref={desk} data-size={size}>
        <div className={css.screen} style={size && { width: widths[size] * scale }}>
          <p>Loading the preview</p>
          <iframe
            src={`/preview/${id}`}
            title={`Preview of the website of ${title}`}
            style={size && { width: widths[size], height: `${100 / scale}%`, transform: scale < 1 ? `scale(${scale})` : undefined }}
          />
        </div>
      </div>
    </section>
  )
}
