import { type RefObject, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Version } from '../../../../../../api/src/change'
import { moment } from '../../../format'
import css from './setup.module.css'
import { useSlide } from './slide'
import { story } from './words'

// What was just saved, and how to take it back.
export type Saved = { text: string; undo?: { to: number; base: number }; bad?: boolean }

type Props = {
  versions: Version[]
  owner: boolean
  busy: boolean
  saved?: Saved
  result: RefObject<HTMLDivElement | null>
  onGoBack: (to: number, base: number, undoing?: boolean) => void
}

const FEW = 5

export function History({ versions, owner, busy, saved, result, onGoBack }: Props) {
  const [all, setAll] = useState(!owner)
  const [sure, setSure] = useState<number>()
  const list = useRef<HTMLOListElement>(null)
  const [opened] = useState(versions[0]!.version)
  useSlide(list)
  const newest = versions[0]!.version
  const oldest = versions.at(-1)!.version

  return (
    <section aria-labelledby="history" className={css.history}>
      <h2 id="history">What was changed</h2>
      <div ref={result} tabIndex={-1} className={css.saved} data-bad={saved?.bad || undefined}>
        <p role="status">{saved?.text}</p>
        {saved?.undo && (
          <button type="button" className={css.text} disabled={busy} onClick={() => onGoBack(saved.undo!.to, saved.undo!.base, true)}>
            Undo
          </button>
        )}
      </div>
      <ol role="list" ref={list} className={css.versions}>
        {(all ? versions : versions.slice(0, FEW)).map((version) => {
          const { version: number, at, by } = version
          const lines = story(version, versions)
          return (
            <li key={number} data-slide={number} data-fresh={number > opened || undefined}>
              <div>
                {lines.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
                <small>
                  {by ?? 'Someone who left'}, <time dateTime={at}>{moment(at)}</time>
                </small>
              </div>
              {number === newest ? (
                <span>How it is now</span>
              ) : !owner ? null : sure === number ? (
                <div key="sure" className={css.sure} role="group" aria-label="Confirm going back">
                  <p>The whole team gets it as it was then. No lead is lost.</p>
                  <button
                    type="button"
                    className={css.yes}
                    disabled={busy}
                    autoFocus
                    onClick={() => {
                      setSure(undefined)
                      onGoBack(number, newest)
                    }}
                  >
                    Yes, go back
                  </button>
                  <button
                    type="button"
                    className={css.text}
                    onClick={() => {
                      flushSync(() => setSure(undefined))
                      document.getElementById(`back-${number}`)?.focus()
                    }}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button key="back" type="button" id={`back-${number}`} className={css.text} disabled={busy} aria-label={`Go back to this, ${moment(at)}`} onClick={() => setSure(number)}>
                  Go back to this
                </button>
              )}
            </li>
          )
        })}
      </ol>
      {!all && versions.length > FEW && (
        <button type="button" className={css.text} onClick={() => setAll(true)}>
          Show {versions.length - FEW} older {versions.length - FEW === 1 ? 'change' : 'changes'}
        </button>
      )}
      {all && oldest > 1 && <p className={css.quiet}>Only the newest {versions.length} are shown.</p>}
    </section>
  )
}
