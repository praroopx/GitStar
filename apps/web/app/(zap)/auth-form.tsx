'use client'

import { type ComponentProps, type SubmitEvent, useState } from 'react'
import { flushSync } from 'react-dom'
import { send } from '../api'
import css from './auth.module.css'
import first from './first-page/first-page.module.css'
import { useLive } from './first-page/live'
import { useGo } from './go'

type Props = { action: 'sign-in' | 'sign-up'; next: string }
type Refusal = { field?: string; message: string }

export function AuthForm({ action, next }: Props) {
  const live = useLive()
  const { going, go, late } = useGo()
  const [asking, setAsking] = useState(false)
  const [shown, setShown] = useState(false)
  const [refusal, setRefusal] = useState<Refusal>()
  const isNew = action === 'sign-up'
  const busy = asking || going

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    setAsking(true)
    setRefusal(undefined)
    // A browser keeps what is typed in a plain field and suggests it later, so the password is dots again.
    setShown(false)
    const result = await send('POST', `auth/${action}/email`, Object.fromEntries(new FormData(form)))
    if ('data' in result) go(next)
    else refuse(form, result.message.replace(/^\[body\.\w+\] /, ''))
    setAsking(false)
  }

  // The API answers with one sentence. It goes to the field it names; "Invalid email or password" goes to the password.
  function refuse(form: HTMLFormElement, message: string) {
    const input = ['password', 'email', 'name']
      .filter((name) => message.toLowerCase().includes(name))
      .map((name) => form.querySelector<HTMLInputElement>(`[name=${name}]`))
      .find(Boolean)
    flushSync(() => setRefusal({ field: input?.name, message }))
    input?.focus()
    input?.select()
  }

  const field = (name: string) => ({ name, error: refusal?.field === name ? refusal.message : undefined })
  return (
    // method="post" keeps the password out of the address bar if the form is sent before the page's script loads
    <form method="post" onSubmit={submit} className={css.form} data-opening={(going && !isNew) || undefined}>
      {isNew && <Field label="Name" {...field('name')} autoComplete="name" required />}
      <Field label="Email" {...field('email')} type="email" autoComplete="email" required />
      <Field
        label={isNew ? 'Password (at least 8 characters)' : 'Password'}
        {...field('password')}
        type={shown ? 'text' : 'password'}
        autoComplete={isNew ? 'new-password' : 'current-password'}
        minLength={isNew ? 8 : undefined}
        maxLength={128}
        spellCheck={false}
        autoCapitalize="none"
        required
      >
        {live && (
          <button type="button" onClick={() => setShown(!shown)}>
            {shown ? 'Hide' : 'Show'}
            <span className={first.hidden}> password</span>
          </button>
        )}
      </Field>
      {refusal && !refusal.field && <p role="alert">{refusal.message}</p>}
      <button className={first.btn} aria-disabled={busy}>
        {busy ? (isNew ? 'Creating your account…' : going ? 'Opening…' : 'Signing in…') : isNew ? 'Create account' : 'Sign in'}
      </button>
      {late}
    </form>
  )
}

function Field({ label, error, children, ...input }: ComponentProps<'input'> & { name: string; label: string; error?: string }) {
  const id = input.name
  return (
    <div className={css.field}>
      <label htmlFor={id}>{label}</label>
      <div>
        <input id={id} aria-invalid={error ? true : undefined} aria-describedby={error && `${id}-error`} {...input} />
        {children}
      </div>
      {error && (
        <p id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
