import type { Metadata } from 'next'
import type { Role } from '../../../../../api/src/blueprint'
import { BRAND } from '../../../brand'
import first from '../../first-page/first-page.module.css'
import { roles } from '../../format'
import { ShutShop } from '../../frame'
import { get, getPerson } from '../../server'
import { Join } from './join'

export const metadata: Metadata = { title: `Your invite, ${BRAND}` }

type Invite = { name: string; invitedBy: string; role: Role; logo?: string | null }

export default async function JoinPage({ params }: PageProps<'/join/[token]'>) {
  const { token } = await params
  const signIn = /^[\w-]+$/.test(token) ? `/sign-in?next=/join/${token}` : '/sign-in'
  const person = await getPerson(signIn)
  const invite = await get<Invite>(`join/${encodeURIComponent(token)}`, signIn)
  return invite ? (
    <ShutShop wall="marigold" title={`Join ${invite.name}`} room={invite.name}>
      {invite.logo && <img src={invite.logo} alt="" />}
      <p>
        {invite.invitedBy} invited you as a {roles[invite.role].name.toLowerCase()}. You {roles[invite.role].can}.
      </p>
      <Join token={token} person={person.name} />
    </ShutShop>
  ) : (
    <ShutShop wall="marigold" title="This link does not work">
      <p>It was already used, cancelled, or is older than 7 days. Ask for a new one.</p>
      <a className={first.btn} href="/">
        Go to your CRMs
      </a>
    </ShutShop>
  )
}
