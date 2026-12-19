import type { Metadata } from 'next'
import type { Role } from '../../../../../api/src/blueprint'
import { BRAND } from '../../../brand'
import { roles } from '../../format'
import { Notice } from '../../frame'
import { get, getPerson } from '../../server'
import { Join } from './join'

export const metadata: Metadata = { title: `Your invite, ${BRAND}` }

export default async function JoinPage({ params }: PageProps<'/join/[token]'>) {
  const { token } = await params
  const signIn = /^[\w-]+$/.test(token) ? `/sign-in?next=/join/${token}` : '/sign-in'
  const person = await getPerson(signIn)
  const invite = await get<{ name: string; invitedBy: string; role: Role }>(`join/${encodeURIComponent(token)}`, signIn)
  return invite ? (
    <Notice title={`Join ${invite.name}`}>
      <p>
        {invite.invitedBy} invited you as a {roles[invite.role].name.toLowerCase()}. You {roles[invite.role].can}.
      </p>
      <Join token={token} person={person.name} />
    </Notice>
  ) : (
    <Notice title="This link does not work">
      <p>It was already used, cancelled, or is older than 7 days. Ask for a new one.</p>
      <a className="button" href="/">
        Go to your CRMs
      </a>
    </Notice>
  )
}
