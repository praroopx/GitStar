import Link from 'next/link'
import type { Role } from '../../../../../api/src/blueprint'
import { roles } from '../../format'
import { get, getPerson } from '../../server'
import { Join } from './join'

export default async function JoinPage({ params }: PageProps<'/join/[token]'>) {
  const { token } = await params
  const signIn = /^[\w-]+$/.test(token) ? `/sign-in?next=/join/${token}` : '/sign-in'
  const person = await getPerson(signIn)
  const invite = await get<{ name: string; invitedBy: string; role: Role }>(`join/${encodeURIComponent(token)}`, signIn)
  return (
    <div className="narrow">
      {invite ? (
        <>
          <h1>Join {invite.name}</h1>
          <p>
            {invite.invitedBy} invited you as a {roles[invite.role].name.toLowerCase()}. You {roles[invite.role].can}.
          </p>
          <Join token={token} person={person.name} />
        </>
      ) : (
        <>
          <h1>This link does not work</h1>
          <p>It was already used, cancelled, or is older than 7 days. Ask for a new one.</p>
          <p>
            <Link href="/">Go to your CRMs</Link>
          </p>
        </>
      )}
    </div>
  )
}
