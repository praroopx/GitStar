'use client'

import { useRouter } from 'next/navigation'
import { type SubmitEvent, useState } from 'react'
import type { Role } from '../../../api/src/blueprint'
import { send } from '../api'
import { day, roles } from './format'
import css from './team.module.css'

export type TeamMember = { id: string; name: string; email: string; role: Role }
export type Invite = { id: string; role: Role; expiresAt: string }

type Props = { id: string; crm: string; me: string; role: Role; members: TeamMember[]; invites: Invite[] }

export function Team({ id, crm, me, role, members, invites }: Props) {
  const router = useRouter()
  const [link, setLink] = useState<string>()
  const [copied, setCopied] = useState(false)
  const [removing, setRemoving] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const owner = role === 'owner'

  async function act(method: string, path: string, body?: object) {
    setBusy(true)
    setError(undefined)
    const result = await send<any>(method, `crm/${id}/${path}`, body)
    setBusy(false)
    if (!('data' in result)) setError(result.message)
    router.refresh()
    return 'data' in result ? { data: result.data } : undefined
  }

  async function invite(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const made = await act('POST', 'invites', Object.fromEntries(new FormData(event.currentTarget)))
    if (!made) return
    setLink(`${window.location.origin}/join/${made.data.token}`)
    setCopied(false)
  }

  async function remove(person: TeamMember) {
    const done = await act('DELETE', `members/${person.id}`)
    setRemoving(undefined)
    setLink(undefined)
    if (done && person.id === me) window.location.assign('/')
  }

  return (
    <div className={css.team}>
      <div className={css.head}>
        <h1>Team</h1>
        <p>
          {members.length === 1 ? 'One person' : `${members.length} people`} can open {crm}.
        </p>
      </div>

      <div className={css.members}>
        <ul className={css.rows}>
          {members.map((person) => (
            <li key={person.id}>
              <div>
                <strong>
                  {person.name}
                  {person.id === me && ' (you)'}
                </strong>
                <small>{person.email}</small>
              </div>
              {owner ? (
                <select
                  aria-label={`Role of ${person.name}`}
                  value={person.role}
                  disabled={busy}
                  onChange={(event) => act('PATCH', `members/${person.id}`, { role: event.target.value })}
                >
                  {Object.entries(roles).map(([key, { name }]) => (
                    <option key={key} value={key}>
                      {name}
                    </option>
                  ))}
                </select>
              ) : (
                <span>{roles[person.role].name}</span>
              )}
              {(owner || person.id === me) &&
                (removing === person.id ? (
                  <div className={css.sure} role="group" aria-label={`Confirm removing ${person.name}`}>
                    <button className={css.yes} onClick={() => remove(person)} disabled={busy} autoFocus>
                      {person.id === me ? 'Yes, leave' : 'Yes, remove'}
                    </button>
                    <button className={css.small} onClick={() => setRemoving(undefined)} disabled={busy}>
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    className={css.small}
                    onClick={() => setRemoving(person.id)}
                    disabled={busy}
                    aria-label={person.id === me ? 'Leave this CRM' : `Remove ${person.name}`}
                  >
                    {person.id === me ? 'Leave' : 'Remove'}
                  </button>
                ))}
            </li>
          ))}
        </ul>
        {error && (
          <p role="alert" className={css.error}>
            {error}
          </p>
        )}
      </div>

      {owner && (
        <section className={css.invite} aria-labelledby="invite">
          <h2 id="invite">Invite someone</h2>
          <form onSubmit={invite}>
            <fieldset>
              <legend>They will be a</legend>
              {(['member', 'viewer'] as const).map((key) => (
                <label key={key}>
                  <input type="radio" name="role" value={key} defaultChecked={key === 'member'} />
                  <span>
                    <strong>{roles[key].name}</strong>, who {roles[key].can}
                  </span>
                </label>
              ))}
            </fieldset>
            <button className="button" disabled={busy}>
              Make invite link
            </button>
          </form>
          {link && (
            <div className={css.link}>
              <label>
                Send this link to one person
                <input readOnly value={link} onFocus={(event) => event.target.select()} />
              </label>
              <button
                className="button"
                onClick={() =>
                  navigator.clipboard.writeText(link).then(
                    () => setCopied(true),
                    () => setError('Could not copy. Select the link and copy it yourself.'),
                  )
                }
              >
                {copied ? 'Copied' : 'Copy'}
              </button>
              <p>It works once, for 7 days. You can see it only now.</p>
            </div>
          )}
          {invites.length > 0 && (
            <>
              <h3>Waiting to be used</h3>
              <ul className={css.waiting}>
                {invites.map((waiting) => (
                  <li key={waiting.id}>
                    <span>
                      {roles[waiting.role].name} link, works until {day(waiting.expiresAt)}
                    </span>
                    <button
                      className={css.small}
                      onClick={() => {
                        // The link shown above may be this one.
                        setLink(undefined)
                        act('DELETE', `invites/${waiting.id}`)
                      }}
                      disabled={busy}
                    >
                      Cancel link
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </div>
  )
}
