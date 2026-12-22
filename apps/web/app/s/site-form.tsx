'use client'

import { type SubmitEvent, useEffect, useRef, useState } from 'react'
import type { Value } from '../../../api/src/blueprint'
import { type Problem, send } from '../api'
import css from './site.module.css'
import type { FormField } from './types'

type Props = { slug: string; id: string; button: string; fields: FormField[]; title: string; preview: boolean }

const inputs = {
  text: { type: 'text', maxLength: 2000 },
  number: { type: 'number', step: 'any', inputMode: 'decimal' },
  money: { type: 'number', step: 'any', inputMode: 'decimal' },
  date: { type: 'date' },
  phone: { type: 'tel', maxLength: 40, autoComplete: 'tel' },
  email: { type: 'email', maxLength: 254, autoComplete: 'email' },
} as const

const check = 'Please check the marked fields.'

export function SiteForm({ slug, id, button, fields: all, title, preview }: Props) {
  // A visitor can't choose a teammate, and must not see who they are.
  const fields = all.filter((field) => field.type !== 'person')
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [problem, setProblem] = useState<Problem>()
  const thanks = useRef<HTMLDivElement>(null)

  useEffect(() => setReady(true), [])
  useEffect(() => {
    if (sent) thanks.current?.focus()
  }, [sent])

  function fail(problem: Problem, form: HTMLFormElement) {
    setProblem(problem)
    setBusy(false)
    const first = fields.find((field) => problem.fields?.[field.id])
    const input = first && form.elements.namedItem(first.id)
    ;((input instanceof RadioNodeList ? input[0] : input) as HTMLElement | null | undefined)?.focus()
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || preview) return
    const form = event.currentTarget
    const typed = new FormData(form)
    const values: Record<string, Value> = {}
    const errors: Record<string, string> = {}
    for (const field of fields) {
      const input = form.elements.namedItem(field.id) as HTMLInputElement | HTMLSelectElement | RadioNodeList
      const text = String(typed.get(field.id) ?? '').trim()
      if (field.type === 'checkbox') values[field.id] = typed.has(field.id)
      // The browser hides half-typed numbers and dates from us, so they would look empty.
      else if ('validity' in input && input.validity.badInput) errors[field.id] = field.type === 'date' ? 'Enter a real date' : 'Enter a number'
      else if (text === '') {
        if (field.required) errors[field.id] = `${field.name} is required`
      } else if (field.type === 'email' && !/^\S+@\S+$/.test(text)) errors[field.id] = 'Enter an email address'
      else values[field.id] = field.type === 'number' || field.type === 'money' ? Number(text) : text
    }
    if (Object.keys(errors).length) return fail({ message: check, fields: errors }, form)

    setBusy(true)
    setProblem(undefined)
    const result = await send('POST', `site/${encodeURIComponent(slug)}/forms/${id}`, { values, website: typed.get('website') ?? '' })
    if ('data' in result) setSent(true)
    else fail(result, form)
  }

  if (sent)
    return (
      <div className={css.thanks} ref={thanks} tabIndex={-1} role="status">
        <h3>Thank you</h3>
        <p>Your details were sent to {title}.</p>
      </div>
    )

  return (
    // Without scripts, "post" keeps what was typed out of the page address.
    <form className={css.sheet} method="post" onSubmit={submit} noValidate aria-busy={busy}>
      <div className={css.fields} data-odd={fields.length % 2 === 1 || undefined}>
        {fields.map((field) => (
          <FieldInput key={field.id} field={field} id={`${id}-${field.id}`} error={problem?.fields?.[field.id]} />
        ))}
      </div>
      <div className={css.trap} aria-hidden="true" inert>
        <label>
          Leave this empty
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {problem && (
        <p className={css.problem} role="alert">
          {problem.message}
        </p>
      )}
      <button className={css.button} disabled={!ready || preview} aria-disabled={busy || undefined}>
        {busy ? 'Sending…' : button}
      </button>
      {!preview && (
        <p className={css.note}>
          Your answers go to {title}. <a href="/privacy#visitors">What happens to them</a>
        </p>
      )}
      {preview && <p className={css.note}>This is a preview, so the form cannot be sent.</p>}
      <noscript>
        <p className={css.note}>This form needs JavaScript. Please turn it on and load the page again.</p>
      </noscript>
    </form>
  )
}

function FieldInput({ field, id, error }: { field: FormField; id: string; error?: string }) {
  const common = { name: field.id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error ? `${id}-error` : undefined, 'aria-required': field.required || undefined }
  const label = (
    <>
      {field.name}
      {field.required && (
        <span className={css.required} aria-hidden="true">
          {' *'}
        </span>
      )}
    </>
  )
  // A few short choices are quicker to tap than to open.
  const few = field.type === 'choice' && field.options.length <= 4 && field.options.join('').length <= 40
  return (
    <div>
      {field.type === 'checkbox' ? (
        <label className={css.tick}>
          <input {...common} type="checkbox" />
          <span>{label}</span>
        </label>
      ) : few ? (
        <fieldset role="radiogroup" aria-required={common['aria-required']} aria-describedby={common['aria-describedby']} aria-invalid={common['aria-invalid']}>
          <legend className={css.label}>{label}</legend>
          <div className={css.choices}>
            {field.options.map((option) => (
              <label key={option}>
                <input type="radio" name={field.id} value={option} />
                <span>{option}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <>
          <label className={css.label} htmlFor={id}>
            {label}
          </label>
          {field.type === 'choice' ? (
            <select {...common} id={id} defaultValue="">
              <option value="" />
              {field.options.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          ) : (
            field.type !== 'person' && <input {...common} {...inputs[field.type]} id={id} />
          )}
        </>
      )}
      {error && (
        <p className={css.error} id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  )
}
