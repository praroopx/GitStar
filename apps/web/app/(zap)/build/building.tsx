'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Draft } from '../../../../api/src/blueprint'
import type { DraftSite } from '../../../../api/src/site'
import { send } from '../../api'
import { kindClass } from '../kinds'
import { band } from './bands'
import base from './base.module.css'
import css from './building.module.css'
import { clock, duration, progress, type Progress, type Row, type Step } from './progress'
import { Result } from './result'

// What GET /api/builds/:id answers.
export type Build = { id: string; status: 'working' | 'done' | 'failed'; steps: Step[]; createdAt: string; description: string; message?: string; draft?: Draft; site?: DraftSite; leftOver?: string[] }

// The server draws without a window, where useLayoutEffect only warns.
const useDraw = typeof window === 'undefined' ? useEffect : useLayoutEffect

export function Building({ loaded, passed, saved }: { loaded: Build; passed: number; saved: boolean }) {
  const [build, setBuild] = useState(loaded)
  const [lost, setLost] = useState(false)
  const working = build.status === 'working'

  useEffect(() => {
    if (!working) return
    let timer: ReturnType<typeof setTimeout>
    let left = false
    async function ask() {
      const result = await send<Build>('GET', `builds/${loaded.id}`)
      if (left) return
      setLost(!('data' in result))
      if ('data' in result) setBuild(result.data)
      timer = setTimeout(ask, 2000)
    }
    timer = setTimeout(ask, 2000)
    return () => {
      left = true
      clearTimeout(timer)
    }
  }, [working, loaded.id])

  const { draft, site } = build
  const took = build.steps.length ? Date.parse(build.steps.at(-1)!.at) - Date.parse(build.createdAt) : 0
  // People wait in another tab, so its name says when there is something to see.
  useEffect(() => {
    if (working) return
    document.title = build.status === 'done' ? `Ready: ${site?.title ?? 'your build'}` : 'This build did not finish'
  }, [working, build.status, site?.title])

  if (build.status === 'done' && draft && site) return <Result id={build.id} description={build.description} draft={draft} site={site} leftOver={build.leftOver ?? []} steps={build.steps} createdAt={build.createdAt} took={took} saved={saved} arrived={loaded.status === 'working'} />
  return <Bench build={build} passed={passed} took={took} lost={lost} />
}

const stages = [
  { now: 'Planning the CRM', done: 'Made the CRM' },
  { now: 'Writing the website', done: 'Made the website' },
  { now: 'Checking and fixing', done: 'Checked' },
]

function Bench({ build, passed, took, lost }: { build: Build; passed: number; took: number; lost: boolean }) {
  const { description, steps, createdAt } = build
  const failed = build.status === 'failed'
  const start = useRef(0)
  const [elapsed, setElapsed] = useState(passed)
  useEffect(() => {
    start.current ||= Date.now() - passed
    if (failed) return
    const timer = setInterval(() => setElapsed(Date.now() - start.current), 1000)
    return () => clearInterval(timer)
  }, [failed, passed])

  const work = useMemo(() => progress(steps, description), [steps, description])
  const { now, stage } = work
  // Without `failed`, the last step is happening now and is not in the list of what is done.
  const log = failed ? work.log : work.log.slice(1)
  const since = (at: string) => Date.parse(at) - Date.parse(createdAt)

  const bench = useRef<HTMLDivElement>(null)
  const nowBox = useRef<HTMLDivElement>(null)
  const bands = useRef<SVGSVGElement>(null)
  const words = failed ? undefined : now.words
  const made = failed ? undefined : now.made
  const link = words || made ? `${words?.start}-${made}` : ''

  useDraw(() => {
    const here = bench.current!
    const draw = () => {
      const mark = here.querySelector('mark[data-on]')
      const row = here.querySelector('[data-row][data-on]')
      const paths = bands.current?.querySelectorAll('path')
      if (!paths || !nowBox.current) return
      paths[0]!.setAttribute('d', mark ? band(here, mark, nowBox.current) : '')
      paths[1]!.setAttribute('d', row ? band(here, nowBox.current, row) : '')
    }
    // Bring both ends into view once. After that the scrolling is the owner's.
    for (const end of here.querySelectorAll<HTMLElement>('[data-on]')) {
      const clip = end.closest<HTMLElement>('[data-clip]')
      if (!clip) continue
      const [a, b] = [end.getBoundingClientRect(), clip.getBoundingClientRect()]
      if (a.top < b.top || a.bottom > b.bottom - 24) clip.scrollTop += a.top - b.top - clip.clientHeight * 0.4
    }
    draw()
    const sizes = new ResizeObserver(draw)
    sizes.observe(here)
    if (nowBox.current) sizes.observe(nowBox.current)
    here.addEventListener('scroll', draw, { passive: true, capture: true })
    document.fonts.ready.then(draw)
    return () => {
      sizes.disconnect()
      here.removeEventListener('scroll', draw, { capture: true })
    }
  }, [link, steps.length])

  const waited = now.wait ? Math.ceil(now.wait - (elapsed - since(steps.at(-1)!.at)) / 1000) : 0
  const lines = !now.wait ? now.lines : waited > 0 ? [`It asked us to wait. Trying again in ${waited} s.`] : ['The wait is over. Asking it again now.']

  return (
    <div className={css.bench}>
      <header className={css.job}>
        <div>
          <h1>{failed ? 'This one did not finish' : 'Building your website and CRM'}</h1>
          <p>
            {failed ? (
              <>It stopped after {duration(took)}. What you wrote is kept.</>
            ) : (
              <>
                Working for <span className={css.time}>{duration(elapsed)}</span>. It can take a few minutes. You can leave this page and come back.
              </>
            )}
          </p>
        </div>
        {!failed && (
          <ol className={css.plan} aria-label="Steps">
            {stages.map((s, i) => (
              <li key={s.now} aria-current={i === stage ? 'step' : undefined} data-done={i < stage || undefined}>
                {i < stage ? s.done : s.now}
              </li>
            ))}
          </ol>
        )}
      </header>

      {/* Only the big changes are read out, not every step. */}
      <p className={base.hidden} role="status">
        {failed ? 'The build did not finish.' : lost ? 'The connection was lost. Trying again.' : `${stage ? `${stages[stage - 1]!.done}. ` : ''}${stages[stage]!.now}.`}
      </p>

      <div className={css.columns} ref={bench}>
        <section className={css.wrote} aria-labelledby="wrote">
          <h2 id="wrote">What you wrote</h2>
          <div className={css.words} data-clip tabIndex={0} role="region" aria-labelledby="wrote">
            <Words text={description} marks={work.marks} on={words?.start} />
          </div>
        </section>

        <section className={css.work} aria-label="The work">
          <div className={css.nowPart} data-failed={failed || undefined}>
            <h2>{failed ? 'What happened' : 'Happening now'}</h2>
            {failed ? (
              <div className={css.stopped}>
                <p>{build.message ?? 'Something went wrong while building. Please try again.'}</p>
                <a className={base.button} href={`/new?from=${build.id}`}>
                  Try again
                </a>
              </div>
            ) : (
              <div className={`${css.now} ${kindClass(link ? now.kind : -1)}`} data-plain={!link || now.kind < 0 || undefined} data-alone={!link || undefined} ref={nowBox}>
                <p className={css.title} data-long={now.title.length > 70 || undefined}>
                  {now.title}
                </p>
                {lines.slice(0, 2).map((line) => (
                  <p key={line}>{line}</p>
                ))}
                {lines.length > 2 && <p>And {lines.length - 2} more.</p>}
              </div>
            )}
            {lost && <p className={css.lost}>We can’t reach the server right now. Trying again every few seconds. You don’t have to do anything.</p>}
          </div>
          {log.length > 0 && (
            <div className={css.logPart}>
              <h2 id="log">Done so far, newest first</h2>
              <Log log={log} since={since} />
            </div>
          )}
        </section>

        <section className={css.made} aria-labelledby="made">
          <h2 id="made">What it has made</h2>
          <Things work={work} on={made} failed={failed} />
        </section>

        {link && (
          // A new key for a new link, so the band is pulled again.
          <svg key={link} ref={bands} className={`${css.bands} ${kindClass(now.kind)}`} aria-hidden="true">
            <path />
            <path />
          </svg>
        )}
      </div>
    </div>
  )
}

// What the owner wrote, letter by letter, with the parts that became something in its colour.
export function Words({ text, marks, on }: { text: string; marks: Progress['marks']; on?: number }) {
  return (
    <p className={css.said} lang="" dir="auto">
      {marks.map((mark, i) => (
        <span key={mark.start}>
          {text.slice(marks[i - 1]?.end ?? 0, mark.start)}
          <mark className={kindClass(mark.kind)} data-on={mark.start === on || undefined} data-plain={mark.kind < 0 || undefined}>
            {text.slice(mark.start, mark.end)}
          </mark>
        </span>
      ))}
      {text.slice(marks.at(-1)?.end ?? 0)}
    </p>
  )
}

export function Log({ log, since }: { log: Progress['log']; since: (at: string) => number }) {
  return (
    <ol className={css.log} tabIndex={0} aria-labelledby="log">
      {log.map(({ at, bold, rest }, i) => (
        <li key={log.length - i}>
          <p>
            <b>{bold}</b> {rest}
          </p>
          <time>{clock(since(at))}</time>
        </li>
      ))}
    </ol>
  )
}

function Things({ work: { kinds, site, stage }, on, failed }: { work: Progress; on?: string; failed: boolean }) {
  const soon = (i: number) => (failed ? 'Not made' : stage === i ? 'Being made' : 'Next')
  const row = ({ id, name, kind, state }: Row, list: boolean) => (
    <li key={id} className={kindClass(kind)} data-row data-list={list || undefined} data-on={id === on || undefined} data-plain={kind < 0 || undefined}>
      {!list && kind >= 0 && <i />}
      <span>{name}</span>
      {state && <small>{state}</small>}
    </li>
  )
  return (
    <div className={css.things} data-clip data-things>
      <div className={css.thing}>
        <h3>
          Your CRM <small>{stage > 0 ? `${kinds.length ? `${kinds.length} ${kinds.length === 1 ? 'kind' : 'kinds'} of leads` : 'Made'}` : soon(0)}</small>
        </h3>
        {kinds.length > 0 && <ul>{kinds.map((kind) => row(kind, true))}</ul>}
      </div>
      <div className={css.thing}>
        <h3>
          Your website <small>{site ? site.sections : soon(1)}</small>
        </h3>
        {site && site.forms.length > 0 && (
          <>
            <p>Forms for your visitors</p>
            <ul>{site.forms.map((form) => row(form, false))}</ul>
          </>
        )}
      </div>
    </div>
  )
}
