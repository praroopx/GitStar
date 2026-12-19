'use client'

import { type SubmitEvent, useEffect, useMemo, useRef, useState } from 'react'
import { send } from '../../api'
import base from '../build/base.module.css'
import { examples } from './examples'
import css from './new.module.css'
import { mentions, topics } from './topics'

const MIN = 20
const MAX = 10_000
type Kept = { text?: string; before?: string }

// `person` is in the name of the draft, so the next person on this computer does not see it.
export function Writer({ person, given }: { person: string; given: string }) {
  const key = `zapfront-draft-${person}`
  const area = useRef<HTMLTextAreaElement>(null)
  const [text, setText] = useState(given)
  // The text an example or a link took the place of. Nothing the owner wrote is ever thrown away.
  const [before, setBefore] = useState('')
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  useEffect(() => {
    let kept: Kept = {}
    try {
      kept = JSON.parse(localStorage.getItem(key) ?? '{}')
    } catch {}
    // What is in the box now, also if it was typed before this script was ready.
    const typed = area.current!.value
    const old = kept.text ?? ''
    setText(typed || old)
    setBefore(typed && old && old !== typed ? old : (kept.before ?? ''))
    setReady(true)
    // Otherwise loading the page again would bring back the first text.
    if (window.location.search) window.history.replaceState(null, '', '/new')
  }, [key])

  useEffect(() => {
    if (!ready) return
    try {
      localStorage.setItem(key, JSON.stringify({ text, before }))
    } catch {}
  }, [key, ready, text, before])

  const said = useMemo(() => mentions(text), [text])
  const left = said.findIndex((words) => !words)
  const length = text.trim().length
  const isExample = examples.some((example) => example.text === text)

  // Back from the next page can show this one exactly as it was left.
  useEffect(() => {
    const back = () => setBusy(false)
    window.addEventListener('pageshow', back)
    return () => window.removeEventListener('pageshow', back)
  }, [])

  function swap(next: string) {
    setBefore(text.trim() && !isExample ? text : before === next ? '' : before)
    setText(next)
    setError(undefined)
    area.current?.focus()
  }

  function start(sentence: string) {
    setText(`${text.trimEnd()}${text.trim() ? '\n\n' : ''}${sentence} `)
    const box = area.current!
    box.focus()
    requestAnimationFrame(() => box.setSelectionRange(box.value.length, box.value.length))
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const wrong = length < MIN ? 'Write a little more first. A few sentences about how people ask and what you do next is enough to start.' : length > MAX ? `This is ${(length - MAX).toLocaleString('en-IN')} characters too long. Please make it shorter.` : undefined
    setError(wrong)
    if (wrong) return area.current?.focus()
    setBusy(true)
    const result = await send<{ id: string }>('POST', 'builds', { description: text })
    if ('data' in result) {
      try {
        localStorage.removeItem(key)
      } catch {}
      return window.location.assign(`/build/${result.data.id}`)
    }
    if (result.status === 409) {
      // Only one build at a time, so the newest is the one that is running. This text stays here as a draft.
      const running = await send<{ id: string } | null>('GET', 'builds')
      if ('data' in running && running.data) return window.location.assign(`/build/${running.data.id}`)
    }
    setError(result.message)
    setBusy(false)
  }

  return (
    <div className={css.desk}>
      <header>
        <h1>Tell it how your business runs</h1>
        <p>Write the way you would tell a new employee, in English, Hindi or both. The more you say, the less it has to guess.</p>
      </header>
      <div className={css.examples}>
        <p id="examples">Not sure how to start? Use an example.</p>
        <div role="group" aria-labelledby="examples">
          {examples.map((example) => (
            <button key={example.name} type="button" onClick={() => swap(example.text)} disabled={!ready || busy} aria-pressed={text === example.text}>
              {example.name} <span>{example.about}</span>
            </button>
          ))}
        </div>
      </div>

      {/* method="post" keeps the text out of the address if the form is sent before this script is ready. */}
      <form className={css.writer} method="post" onSubmit={submit} noValidate>
        <div className={css.paper}>
          <label htmlFor="about">Your business, in your own words</label>
          <p id="note">An AI reads this, so leave out the names and numbers of real customers.</p>
          <div className={css.box}>
            {/* The same text once more, invisible, so the box is always as tall as what is in it. */}
            <div aria-hidden="true">{text}{'\n '}</div>
            <textarea
              id="about"
              name="description"
              ref={area}
              aria-describedby="note problem"
              aria-invalid={error ? true : undefined}
              dir="auto"
              value={text}
              onChange={(event) => setText(event.target.value)}
              readOnly={busy}
              placeholder="We are a gym in Baner with two trainers. Most people ask about the monthly fee first, and we invite them for a free trial."
            />
          </div>
        </div>
        <footer>
          <div>
            <p id="problem" role="alert">
              {error}
            </p>
            {!error && (
              <p className={css.count}>
                {length > MAX * 0.9 ? `${length.toLocaleString('en-IN')} of ${MAX.toLocaleString('en-IN')} characters` : left >= 0 && length >= MIN ? `You could add: ${topics[left]!.title.toLowerCase()}` : 'You see the result before you keep it.'}
              </p>
            )}
          </div>
          {before && before !== text && (
            <button type="button" className={css.link} onClick={() => swap(before)} disabled={busy}>
              Put my other text back
            </button>
          )}
          <button className={base.button} disabled={!ready || busy}>
            {busy ? 'Starting…' : 'Build my website and CRM'}
          </button>
        </footer>
      </form>

      <aside className={css.help}>
        <h2>What to write about</h2>
        <ul>
          {topics.map((topic, i) => (
            <li key={topic.title} data-said={Boolean(said[i]) || undefined}>
              <h3>{topic.title}</h3>
              {said[i] ? (
                <p>
                  <span className={base.hidden}>You wrote about this: </span>
                  <q lang="" dir="auto">{said[i]}</q>
                </p>
              ) : (
                <>
                  <p>{topic.help}</p>
                  <button type="button" onClick={() => start(topic.start)} disabled={!ready || busy}>
                    {topic.start} …
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
        <p className={css.small}>We look for common words, so a topic can stay open after you wrote about it. That is fine.</p>
      </aside>
    </div>
  )
}
