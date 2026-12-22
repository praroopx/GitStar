'use client'

import { useRouter } from 'next/navigation'
import { Fragment, type MouseEvent, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { send } from '../../api'
import { initials } from '../board/dates'
import { glide } from '../board/glide'
import base from '../build/base.module.css'
import { useGo } from '../go'
import { kindClass } from '../kinds'
import css from './ready.module.css'

export type Template = { id: string; name: string; about: string; kinds: { plural: string; stages: string[] }[]; forms: string[] }

// As in ready.module.css. Then what is inside stands beside the list, and there is always one open.
const WIDE = '(min-width: 861px)'
const onWide = (tell: () => void) => {
  const screen = matchMedia(WIDE)
  screen.addEventListener('change', tell)
  return () => screen.removeEventListener('change', tell)
}

const many = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`

export function Ready({ own, ready }: { own: Template[]; ready: Template[] }) {
  const router = useRouter()
  const { going, go, late } = useGo()
  const wide = useSyncExternalStore(onWide, () => matchMedia(WIDE).matches, () => false)
  const [picked, setPicked] = useState<string>()
  const [deleted, setDeleted] = useState<Template[]>([])
  const [sure, setSure] = useState(false)
  const [asking, setAsking] = useState<'make' | 'delete'>()
  const [problem, setProblem] = useState<string>()
  const list = useRef<HTMLUListElement>(null)
  const held = useRef<{ row: HTMLElement; top: number }>(undefined)
  // If an answer gets lost, trying again must not make a second CRM.
  const ids = useRef<Record<string, string>>({})

  const mine = own.filter((t) => !deleted.some(({ id }) => id === t.id))
  const all = [...mine, ...ready]
  const open = all.find((t) => t.id === picked) ?? (wide ? all[0] : undefined)
  const busy = !!asking || going

  // On a phone the one above closes. The row you pressed stays under your finger.
  useLayoutEffect(() => {
    if (held.current) window.scrollBy({ top: held.current.row.getBoundingClientRect().top - held.current.top, behavior: 'instant' })
    held.current = undefined
  }, [picked])

  function pick(event: MouseEvent<HTMLElement>, id: string) {
    const row = event.currentTarget
    if (busy) return
    held.current = { row, top: row.getBoundingClientRect().top }
    glide(() => {
      setPicked(open?.id === id && !wide ? undefined : id)
      setSure(false)
      setProblem(undefined)
    })
    if (wide) return
    // Opened low on the screen, it would be out of sight.
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    document.getElementById('inside')?.scrollIntoView({ block: 'nearest', behavior: calm ? 'instant' : 'smooth' })
  }

  async function make({ id: template }: Template) {
    if (busy) return
    setAsking('make')
    setProblem(undefined)
    const id = (ids.current[template] ??= crypto.randomUUID())
    const result = await send('POST', 'crm/from-template', { id, template })
    if ('data' in result) {
      delete ids.current[template]
      go(`/w/${id}`)
    } else setProblem(result.message)
    setAsking(undefined)
  }

  async function remove(template: Template) {
    if (busy) return
    setAsking('delete')
    setProblem(undefined)
    const result = await send('DELETE', `my-templates/${template.id}`)
    setAsking(undefined)
    // Not found: it was already deleted, such as in another tab.
    if ('message' in result && result.status !== 404) return setProblem(result.message)
    glide(() => {
      setDeleted((before) => [...before, template])
      setSure(false)
    })
    // The button that was pressed is gone with the template.
    list.current!.querySelector('button')!.focus()
    router.refresh()
  }

  return (
    <div className={css.ready}>
      <header>
        <h1>Start from a ready one</h1>
        <p>Look inside, then make a copy that is yours: a CRM, and a website with its forms. The businesses from us are made up.</p>
      </header>
      <p role="status" className={base.hidden}>
        {deleted.length > 0 && `“${deleted.at(-1)!.name}” is deleted.`}
      </p>
      <ul role="list" ref={list} className={css.all} style={{ '--rows': all.length + (mine.length ? 2 : 0) } as React.CSSProperties}>
        {all.map((template, i) => {
          const { id, name, about, kinds } = template
          const isOpen = template === open
          const isMine = i < mine.length
          return (
            <Fragment key={id}>
              {mine.length > 0 && (i === 0 || i === mine.length) && (
                <li className={css.group}>
                  <h2>{isMine ? 'Your own' : 'From us'}</h2>
                </li>
              )}
              <li>
                <button type="button" className={css.row} data-card={id} aria-expanded={isOpen} aria-controls={isOpen ? 'inside' : undefined} aria-disabled={busy || undefined} onClick={(event) => pick(event, id)}>
                  {isOpen && <i data-card="open" />}
                  <span className={css.letters} aria-hidden="true">
                    {initials(name)}
                  </span>
                  <span>
                    <strong>{name}</strong>
                    {/* One of your own can be without a website, and then nothing tells what it is about. */}
                    <span>{about || kinds.map(({ plural }) => plural).join(', ')}</span>
                  </span>
                </button>
                {isOpen && (
                  <section id="inside" className={css.inside} aria-label={`What is inside ${name}`} data-opening={asking === 'make' || going || undefined}>
                    <h2>{name}</h2>
                    <h3>{many(kinds.length, 'list')} in your CRM, with these stages</h3>
                    <ul role="list" className={css.lanes}>
                      {kinds.map(({ plural, stages }, i) => (
                        <li key={plural} className={`${css.lane} ${kindClass(i)}`} style={{ '--i': i } as React.CSSProperties}>
                          <h4>{plural}</h4>
                          {stages.length > 0 ? (
                            <ol aria-label={`Stages of ${plural}`}>
                              {stages.map((stage) => (
                                <li key={stage}>{stage}</li>
                              ))}
                            </ol>
                          ) : (
                            <p>One list, without stages.</p>
                          )}
                        </li>
                      ))}
                    </ul>
                    <h3>{template.forms.length ? `${many(template.forms.length, 'form')} on your website` : 'No forms on a website'}</h3>
                    {template.forms.length > 0 && (
                      <ul role="list" className={css.forms}>
                        {template.forms.map((form) => (
                          <li key={form}>{form}</li>
                        ))}
                      </ul>
                    )}
                    <footer>
                      {/* The keys keep the two pairs of buttons apart, or React would reuse one for the other and never move the focus. */}
                      {sure ? (
                        <Fragment key="sure">
                          <p className={css.question}>{problem ? <span role="alert">{problem}</span> : <>Delete the template “{name}”? The CRMs you made from it stay.</>}</p>
                          <button type="button" className={`${base.button} ${css.yes}`} onClick={() => remove(template)} aria-disabled={busy} autoFocus>
                            {asking === 'delete' ? 'Deleting…' : 'Yes, delete'}
                          </button>
                          <button
                            type="button"
                            className={css.text}
                            aria-disabled={busy}
                            onClick={() => {
                              if (busy) return
                              flushSync(() => {
                                setSure(false)
                                setProblem(undefined)
                              })
                              document.getElementById('delete')?.focus()
                            }}
                          >
                            Keep it
                          </button>
                        </Fragment>
                      ) : (
                        <Fragment key="make">
                          <div>
                            {problem ? <p role="alert">{problem}</p> : <p>{isMine ? 'It starts without leads.' : 'It starts with a few made-up leads.'} The website stays private until you publish it.</p>}
                            {late}
                          </div>
                          {isMine && (
                            <button type="button" id="delete" className={css.text} aria-disabled={busy} aria-label={`Delete the template ${name}`} onClick={() => !busy && setSure(true)}>
                              Delete
                            </button>
                          )}
                          <button type="button" className={base.button} onClick={() => make(template)} aria-disabled={busy} aria-busy={busy}>
                            {busy ? 'Making your CRM…' : 'Make this CRM'}
                          </button>
                        </Fragment>
                      )}
                    </footer>
                  </section>
                )}
              </li>
            </Fragment>
          )
        })}
      </ul>
    </div>
  )
}
