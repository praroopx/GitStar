'use client'

import { type SubmitEvent, useState } from 'react'
import { send } from '../api'
import css from './auth.module.css'

type Props = { action: 'sign-in' | 'sign-up'; button: string; next: string }

export function AuthForm({ action, button, next }: Props) {
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(undefined)
    const result = await send('POST', `auth/${action}/email`, Object.fromEntries(new FormData(event.currentTarget)))
    // A full page load, so nothing cached from before signing in is shown.
    if ('data' in result) return window.location.assign(next)
    setError(result.message)
    setBusy(false)
  }

  const isNew = action === 'sign-up'
  return (
    // method="post" keeps the password out of the address bar if the form is sent before the page's script loads
    <form method="post" onSubmit={submit} className={css.form}>
      {isNew && (
        <label>
          Name
          <input name="name" autoComplete="name" required />
        </label>
      )}
      <label>
        Email
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        {isNew ? 'Password (at least 8 characters)' : 'Password'}
        <input
          name="password"
          type="password"
          autoComplete={isNew ? 'new-password' : 'current-password'}
          minLength={isNew ? 8 : undefined}
          maxLength={128}
          required
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="button" disabled={busy}>
        {button}
      </button>
    </form>
  )
}
