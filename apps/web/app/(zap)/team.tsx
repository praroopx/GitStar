'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import type { Role } from '../../../api/src/blueprint'
import { send } from '../api'
import { roles } from './format'
import { InvitePeople, type Waiting } from './invite'
import css from './team.module.css'

export type TeamMember = { id: string; name: string; email: string; role: Role }

type Props = { id: string; crm: string; me: string; guest: boolean; focus: boolean; role: Role; members: TeamMember[]; invites: Waiting[]; testInbox: string | null }

export function Team({ id, crm, me, guest, focus, role, members, invites, testInbox }: Props) {
  const router = useRouter()
  const [removing, setRemoving] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const owner = role === 'owner'

  async function act(method: string, path: string, body?: object) {
    setBusy(true)
    setError(undefined)
    const result = await send(method, `crm/${id}/${path}`, body)
    setBusy(false)
    if (!('data' in result)) setError(result.message)
    router.refresh()
    return 'data' in result
  }

  async function remove(person: TeamMember) {
    const done = await act('DELETE', `members/${person.id}`)
    setRemoving(undefined)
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

      {owner && <InvitePeople id={id} crm={crm} guest={guest} focus={focus} testInbox={testInbox} invites={invites} changed={router.refresh} />}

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
    </div>
  )
}
