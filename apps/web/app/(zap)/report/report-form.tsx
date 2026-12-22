'use client'

import { type SubmitEvent, useEffect, useRef, useState } from 'react'
import { type Problem, send } from '../../api'
import first from '../first-page/first-page.module.css'
import { useLive } from '../first-page/live'
import css from './report.module.css'

// The same names as in reports.ts of the API.
const reasons = {
  scam: 'It tricks people out of money or details',
  pretending: 'It pretends to be someone else',
  private: 'It shows someone’s private details',
  harmful: 'It is hateful, violent or dangerous',
  other: 'Something else',
}

export function ReportForm({ slug, title }: { slug: string; title: string }) {
  const live = useLive()
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [problem, setProblem] = useState<Problem>()
  const form = useRef<HTMLFormElement>(null)
  const thanks = useRef<HTMLDivElement>(null)
  const errors = problem?.fields

  useEffect(() => {
    if (sent) thanks.current?.focus()
  }, [sent])
  useEffect(() => {
    if (errors) form.current?.querySelector<HTMLElement>('[aria-invalid] input, [aria-invalid]:not(fieldset)')?.focus()
  }, [errors])

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setProblem(undefined)
    const result = await send('POST', 'report', { site: slug, ...Object.fromEntries(new FormData(event.currentTarget)) })
    setBusy(false)
    if ('data' in result) setSent(true)
    else setProblem(result)
  }

  if (sent)
    return (
      <div className={css.thanks} ref={thanks} tabIndex={-1} role="status">
        <h2>Thank you, your report was sent</h2>
        <p>We will look at {title}.</p>
      </div>
    )

  const error = (name: string) =>
    errors?.[name] && (
      <p className={css.error} id={`${name}-error`}>
        {errors[name]}
      </p>
    )
  const described = (name: string) => ({ 'aria-invalid': errors?.[name] ? true : undefined, 'aria-describedby': errors?.[name] && `${name}-error` })
  return (
    // Without scripts, "post" keeps what was typed out of the page address.
    <form method="post" ref={form} onSubmit={submit} onChange={() => setProblem(undefined)} className={css.form} noValidate aria-busy={busy}>
      <p className={css.which}>
        You are reporting <strong>{title}</strong>
      </p>
      <fieldset {...described('reason')}>
        <legend>What is wrong with it?</legend>
        {Object.entries(reasons).map(([id, words]) => (
          <label key={id}>
            <input type="radio" name="reason" value={id} />
            {words}
          </label>
        ))}
        {error('reason')}
      </fieldset>
      <div>
        <label htmlFor="details">What did you see? (optional)</label>
        <textarea id="details" name="details" rows={4} maxLength={1000} {...described('details')} />
        {error('details')}
      </div>
      <div>
        <label htmlFor="email">Your email, if we may ask you something (optional)</label>
        <input id="email" name="email" type="email" autoComplete="email" maxLength={254} {...described('email')} />
        {error('email')}
      </div>
      {problem && !errors && <p role="alert">{problem.message}</p>}
      <button className={first.btn} disabled={!live} aria-disabled={busy || undefined}>
        {busy ? 'Sending…' : 'Send report'}
      </button>
      <noscript>
        <p>This form needs JavaScript. Please turn it on and load the page again.</p>
      </noscript>
    </form>
  )
}
