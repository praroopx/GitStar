import type { Metadata } from 'next'
import type { Role } from '../../../../../api/src/blueprint'
import { BRAND } from '../../../brand'
import first from '../../first-page/first-page.module.css'
import { isGuest } from '../../w/[crm]/demo-note'
import { roles } from '../../format'
import { ShutShop } from '../../frame'
import { findPerson, get } from '../../server'
import { Join } from './join'

export const metadata: Metadata = { title: `Your invite, ${BRAND}` }

type Invite = { name: string; invitedBy: string; role: Role; logo: string | null }

export default async function JoinPage({ params }: PageProps<'/join/[token]'>) {
  const { token } = await params
  const [person, invite] = await Promise.all([findPerson(), get<Invite>(`join/${encodeURIComponent(token)}`)])
  if (!invite) {
    return (
      <ShutShop title="This link does not work">
        <p>It was already used, cancelled, or is older than 7 days. Ask for a new one.</p>
        <a className={first.btn} href="/">
          {person ? 'Go to your CRMs' : `See what ${BRAND} is`}
        </a>
      </ShutShop>
    )
  }
  const back = `?next=/join/${token}`
  return (
    <ShutShop title={`Join ${invite.name}`} room={invite.name}>
      {invite.logo && <img src={invite.logo} alt="" />}
      <p>
        {invite.invitedBy} invited you as {invite.role === 'owner' ? 'an' : 'a'} {roles[invite.role].name.toLowerCase()}. You {roles[invite.role].can}.
      </p>
      {/* A guest is deleted after a day, so the invite is for an account of their own. */}
      {person && !isGuest(person) ? (
        <Join token={token} person={person.name} />
      ) : (
        <>
          <a className={first.btn} href={`/sign-up${back}`}>
            Create an account to join
          </a>
          <p>
            Already have one? <a href={`/sign-in${back}`}>Sign in</a>
          </p>
        </>
      )}
    </ShutShop>
  )
}
