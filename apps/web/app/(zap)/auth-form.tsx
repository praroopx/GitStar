'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { type ComponentProps, type SubmitEvent, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { type Problem, send } from '../api'
import css from './auth.module.css'
import { withNext } from './come-back'
import first from './first-page/first-page.module.css'
import { useLive } from './first-page/live'
import { useGo } from './go'

// The address an email went to. Kept in this tab, so that it is never in the address bar or in a log.
const SENT_TO = 'sent-to'
const never = () => () => {}
const useSentTo = () => useSyncExternalStore(never, () => sessionStorage.getItem(SENT_TO) ?? '', () => '')

type Refusal = { field?: string; message: string }

// What every form in the door does: one question at a time, and a mistake is written next to the field it is about.
export function useAsk() {
  const [asking, setAsking] = useState(false)
  const [refusal, setRefusal] = useState<Refusal>()

  // Gives back the problem, if there is one.
  async function ask(path: string, body: object): Promise<Problem | undefined> {
    setAsking(true)
    setRefusal(undefined)
    const result = await send('POST', `auth/${path}`, body)
    setAsking(false)
    return 'data' in result ? undefined : result
  }

  // The API answers with one sentence. It goes to the field it names; "Invalid email or password" goes to the password.
  function refuse(form: HTMLFormElement, { message }: Problem) {
    const input = ['password', 'email', 'name']
      .filter((name) => message.toLowerCase().includes(name))
      .map((name) => form.querySelector<HTMLInputElement>(`[name=${name}]:not([type=hidden])`))
      .find(Boolean)
    flushSync(() => setRefusal({ field: input?.name, message: message.replace(/^\[body\.\w+\] /, '') }))
    input?.focus()
    input?.select()
  }

  const field = (name: string) => ({ name, error: refusal?.field === name ? refusal.message : undefined })
  return { asking, ask, refuse, field, trouble: refusal && !refusal.field ? <p role="alert">{refusal.message}</p> : null }
}

type Props = { action: 'sign-in' | 'sign-up'; next?: string }

export function AuthForm({ action, next }: Props) {
  const router = useRouter()
  const { going, go, late } = useGo()
  const { asking, ask, refuse, field, trouble } = useAsk()
  const [leaving, setLeaving] = useState(false)
  const isNew = action === 'sign-up'
  const busy = asking || going || leaving

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const typed = Object.fromEntries(new FormData(form))
    const problem = await ask(`${action}/email`, { ...typed, callbackURL: withNext('/confirmed', next) })
    const unconfirmed = problem?.message === 'Email not verified'
    if (problem && !unconfirmed) return refuse(form, problem)
    if (!isNew && !unconfirmed) return go(next ?? '/')
    setLeaving(true)
    sessionStorage.setItem(SENT_TO, String(typed.email))
    router.push(withNext(unconfirmed ? '/check-email?again' : '/check-email', next))
  }

  return (
    // method="post" keeps the password out of the address bar if the form is sent before the page's script loads
    <form method="post" onSubmit={submit} className={css.form} data-opening={(going && !isNew) || undefined}>
      {isNew && <Field label="Name" {...field('name')} autoComplete="name" required />}
      <Field label="Email" {...field('email')} type="email" autoComplete="email" required />
      <Password label={isNew ? 'Password (at least 8 characters)' : 'Password'} {...field('password')} isNew={isNew} busy={busy} />
      {!isNew && (
        <Link className={css.forgot} href={withNext('/forgot', next)}>
          Forgot your password?
        </Link>
      )}
      {trouble}
      <button className={first.btn} aria-disabled={busy}>
        {busy ? (isNew ? 'Creating your account…' : going ? 'Opening…' : 'Signing in…') : isNew ? 'Create account' : 'Sign in'}
      </button>
      {late}
    </form>
  )
}

// Under "Check your email": where it went, and a new one for whoever got nothing.
export function SentTo({ again, next }: { again: boolean; next?: string }) {
  const address = useSentTo()
  return (
    <>
      <p className={css.lead}>
        {again && 'Your email is not confirmed yet. '}
        We sent {again ? 'a new link' : 'an email'} to {address ? <strong>{address}</strong> : 'your address'}. Open {again ? 'it' : 'the link in it'} to go on.
      </p>
      <p>Nothing after a minute? Look in your spam folder too. We send at most 3 of these an hour to one address.</p>
      <LinkForm key={address} kind="confirm" next={next} address={address} />
    </>
  )
}

const links = {
  confirm: { path: 'send-verification-email', page: ['callbackURL', '/confirmed'], sent: 'If this address still has to be confirmed, a new link is on its way.' },
  reset: { path: 'request-password-reset', page: ['redirectTo', '/new-password'], sent: 'If this address has an account, a link is on its way. It works once, for 1\u00a0hour.' },
} as const

// Asks for a link by email. With an address that we know already, it is one quiet button.
export function LinkForm({ kind, next, address }: { kind: keyof typeof links; next?: string; address?: string }) {
  const { asking, ask, refuse, field, trouble } = useAsk()
  const [sent, setSent] = useState(false)
  const { path, page, sent: said } = links[kind]

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (asking) return
    const form = event.currentTarget
    setSent(false)
    const problem = await ask(path, { ...Object.fromEntries(new FormData(form)), [page[0]]: withNext(page[1], next) })
    if (problem) refuse(form, problem)
    else setSent(true)
  }

  return (
    <form method="post" onSubmit={submit} className={css.form}>
      {address ? <input type="hidden" name="email" value={address} /> : <Field label="Email" {...field('email')} type="email" autoComplete="email" required />}
      {trouble}
      {/* The same for every address, so it doesn't reveal who has an account. */}
      <p role="status" className={css.sent}>
        {sent && (address ? said : `${said} We send at most 3 of these an hour to one address.`)}
      </p>
      <button className={address ? css.quiet : first.btn} aria-disabled={asking}>
        {asking ? 'Sending…' : sent || address ? 'Send it again' : 'Send me a link'}
      </button>
    </form>
  )
}

export function NewPasswordForm({ token, next }: { token: string; next?: string }) {
  const { going, go, late } = useGo()
  const { asking, ask, refuse, field, trouble } = useAsk()
  const [ended, setEnded] = useState(false)
  const busy = asking || going

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const problem = await ask('reset-password', { token, newPassword: new FormData(form).get('password') })
    if (!problem) go(withNext('/sign-in?reset', next))
    else if (problem.message === 'Invalid token') setEnded(true)
    else refuse(form, problem)
  }

  return (
    <form method="post" onSubmit={submit} className={css.form}>
      <Password label="New password (at least 8 characters)" {...field('password')} isNew busy={busy} />
      {trouble}
      {ended && (
        <p role="alert">
          This link was used already, or is older than 1&nbsp;hour. <Link href={withNext('/forgot', next)}>Get a new one</Link>
        </p>
      )}
      <button className={first.btn} aria-disabled={busy}>
        {busy ? 'Saving…' : 'Save my new password'}
      </button>
      {late}
    </form>
  )
}

type PasswordProps = { name: string; label: string; error?: string; isNew: boolean; busy: boolean }

function Password({ isNew, busy, ...field }: PasswordProps) {
  const live = useLive()
  const [shown, setShown] = useState(false)
  return (
    <Field
      {...field}
      // A browser keeps what is typed in a plain field and suggests it later, so the password is dots again while it is sent.
      type={shown && !busy ? 'text' : 'password'}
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
