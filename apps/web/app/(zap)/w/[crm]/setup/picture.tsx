import { useEffect, useRef, useState } from 'react'
import type { Kind, Row, Side } from './compare'
import css from './setup.module.css'
import { useSlide } from './slide'

// A list as it is now, and next to it as it will be. The second one starts like the first and then changes,
// so the eye sees what is new and what moves out of its way.
export function Picture({ kind: { before, after } }: { kind: Kind }) {
  const [changed, setChanged] = useState(() => !before || !after || matchMedia('(prefers-reduced-motion: reduce)').matches)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    // On a phone it is further down, and it waits until someone looks at it.
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry!.isIntersecting) return
        watch.disconnect()
        timer = setTimeout(() => setChanged(true), 600)
      },
      { threshold: 0.35 },
    )
    watch.observe(box.current!)
    return () => {
      watch.disconnect()
      clearTimeout(timer)
    }
  }, [])
  return (
    <div className={css.kind} ref={box}>
      <Half title="Now" side={before} none="Not there yet." />
      <Half title="After" side={changed ? after : before} none="Hidden, with its leads. It comes back when you go back." changing={!changed} />
    </div>
  )
}

function Half({ title, side, none, changing }: { title: string; side?: Side; none: string; changing?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  useSlide(box)
  return (
    <div className={css.half} ref={box}>
      <p>{title}</p>
      {side ? (
        <>
          <h4 key={side.plural}>{side.plural}</h4>
          <Rows title="Stages" rows={side.stages} plain={changing} />
          <Rows title="Fields" rows={side.fields} plain={changing} />
        </>
      ) : (
        <p className={css.none}>{none}</p>
      )}
    </div>
  )
}

function Rows({ title, rows, plain }: { title: string; rows: Row[]; plain?: boolean }) {
  if (!rows.length) return null
  return (
    <>
      <h5 data-slide={title}>{title}</h5>
      <ul role="list">
        {rows.map((row) =>
          'more' in row ? (
            <li key={row.id} data-slide={row.id} data-more="">
              {row.more} more
            </li>
          ) : (
            <li key={row.id} data-slide={row.id} data-mark={(!plain && row.mark) || undefined}>
              <span key={row.name}>{row.name}</span>
              {!plain && row.mark && <small>{row.mark}</small>}
            </li>
          ),
        )}
      </ul>
    </>
  )
}
