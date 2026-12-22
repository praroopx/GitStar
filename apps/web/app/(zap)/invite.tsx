'use client'

import { type SubmitEvent, useState } from 'react'
import type { Role } from '../../../api/src/blueprint'
import { send } from '../api'
import { BRAND } from '../brand'
import { day, roles } from './format'
import { addresses } from './invites'
import css from './team.module.css'

export type Waiting = { id: string; role: Role; email: string | null; expiresAt: string }
type Made = Waiting & { token: string; sent?: boolean }
type Props = { id: string; crm: string; guest: boolean; focus: boolean; testInbox: string | null; invites: Waiting[]; changed: () => void }

// Everyone gets their own link: we email it, or the owner sends it.
export function InvitePeople({ id, crm, guest, focus, testInbox, invites, changed }: Props) {
  const [text, setText] = useState('')
  const [role, setRole] = useState<Role>('member')
  const [made, setMade] = useState<Made[]>([])
  const [already, setAlready] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const emails = addresses(text)
  const sent = made.filter((one) => one.sent)
  const links = made.filter((one) => !one.sent)

  async function ask<T>(method: string, path: string, body?: object): Promise<T | undefined> {
    setBusy(true)
    setError(undefined)
    setMade([])
    setAlready([])
    const result = await send<T>(method, `crm/${id}/invites${path}`, body)
    setBusy(false)
    changed()
    if ('data' in result) return result.data
    setError(result.message)
  }

  async function email(role: Role, emails: string[]) {
    const done = await ask<{ invites: Made[]; already: string[] }>('POST', '', { role, emails })
    if (!done) return false
    setMade(done.invites)
    setAlready(done.already)
    return true
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (guest) return link()
    if (await email(role, emails)) setText('')
  }

  async function link() {
    const one = await ask<Made>('POST', '', { role })
    if (one) setMade([one])
  }

  return (
    <>
      <section className={css.invite} aria-labelledby="invite">
        <h2 id="invite">Invite people</h2>
        <form onSubmit={submit}>
          {guest ? (
            <p>A demo sends no emails, but you can make a link.</p>
          ) : (
            <div className={css.emails}>
              <label htmlFor="emails">Email addresses</label>
              <textarea
                id="emails"
                rows={2}
                value={text}
                onChange={(event) => setText(event.target.value)}
                aria-describedby="emails-help"
                inputMode="email"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus={focus}
                required
              />
              <p id="emails-help">For several people, put a comma between the addresses.</p>
            </div>
          )}
          <fieldset>
            <legend>Invite as</legend>
            {(['member', 'viewer', 'owner'] as const).map((key) => (
              <label key={key}>
                <input type="radio" name="role" value={key} checked={role === key} onChange={() => setRole(key)} />
                <span>
                  <strong>{roles[key].name}</strong>
                  <small>{roles[key].can}</small>
                </span>
              </label>
            ))}
          </fieldset>
          <div className={css.ways}>
            {!guest && (
              <button className="button" disabled={busy}>
                {busy ? 'One moment…' : emails.length > 1 ? `Send ${emails.length} invites` : 'Send invite'}
              </button>
            )}
            <button type={guest ? 'submit' : 'button'} className={guest ? 'button' : 'button quiet'} onClick={guest ? undefined : link} disabled={busy}>
              Make a link
            </button>
          </div>
          {!guest && testInbox && (
            <p className={css.note}>
              No mail service is set up yet, so emails reach nobody. You can read them in the <a href={testInbox}>test inbox</a>.
            </p>
          )}
        </form>

        <div role="status">
          {sent.length > 0 && <p className={css.said}>Sent to {sent.map((one) => one.email).join(', ')}.</p>}
          {already.length > 0 && (
            <p className={css.said}>
              {already.join(', ')} {already.length === 1 ? 'is' : 'are'} already on the team.
            </p>
          )}
          {links.map((one) => (
            <OneLink key={one.id} crm={crm} made={one} />
          ))}
        </div>
        {error && (
          <p role="alert" className={css.error}>
            {error}
          </p>
        )}

      </section>

      {invites.length > 0 && (
        <section className={css.waiting} aria-labelledby="waiting">
          <h2 id="waiting">Waiting for an answer</h2>
          <ul>
            {invites.map((one) => {
              const who = one.email ?? 'Anyone with the link'
              return (
                <li key={one.id}>
                  <div>
                    <strong>{who}</strong>
                    <small>
                      {roles[one.role].name}, until {day(one.expiresAt)}
                    </small>
                  </div>
                  <span>
                    {one.email && !guest && (
                      <button className={css.small} onClick={() => email(one.role, [one.email!])} disabled={busy} aria-label={`Send the invite to ${who} again`}>
                        Send again
                      </button>
                    )}
                    <button className={css.small} onClick={() => ask('DELETE', `/${one.id}`)} disabled={busy} aria-label={`Cancel the invite: ${who}`}>
                      Cancel
                    </button>
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </>
  )
}

function OneLink({ crm, made }: { crm: string; made: Made }) {
  const [copied, setCopied] = useState<'yes' | 'no'>()
  const { origin, hostname } = window.location
  const link = `${origin}/join/${made.token}`
  const words = `Join ${crm} on ${BRAND}: ${link}`
  return (
    <div className={css.link}>
      <label>
        {made.email ? `The email to ${made.email} could not be sent. Send them this link` : 'Send this link to one person'}
        <input readOnly value={link} onFocus={(event) => event.target.select()} />
      </label>
      <div className={css.ways}>
        <button
          className="button"
          onClick={() =>
            navigator.clipboard.writeText(link).then(
              () => setCopied('yes'),
              () => setCopied('no'),
            )
          }
        >
          {copied === 'yes' ? 'Copied' : 'Copy link'}
        </button>
        <a className="button quiet" href={`https://wa.me/?text=${encodeURIComponent(words)}`} target="_blank" rel="noreferrer">
          Send on WhatsApp
        </a>
      </div>
      {copied === 'no' && <p role="alert">Could not copy. Select the link and copy it yourself.</p>}
      <p>It works once, for 7 days. You can see it only now.</p>
      {/^(localhost|127\.)/.test(hostname) && <p>{BRAND} runs only on this computer now, so the link opens only here.</p>}
    </div>
  )
}
