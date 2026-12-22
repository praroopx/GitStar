import type { Metadata } from 'next'
import type { Role } from '../../../../../../api/src/blueprint'
import { BRAND } from '../../../../brand'
import { Desk } from '../../../desk'
import { NoAccess } from '../../../no-access'
import { get, getCrms, getPerson } from '../../../server'
import type { Waiting } from '../../../invite'
import { Team, type TeamMember } from '../../../team'
import { isGuest } from '../demo-note'

export const metadata: Metadata = { title: `Team, ${BRAND}` }

export default async function TeamPage({ params, searchParams }: PageProps<'/w/[crm]/team'>) {
  const { crm: id } = await params
  const { invite } = await searchParams
  const [person, crms, team] = await Promise.all([
    getPerson(),
    getCrms(),
    get<{ role: Role; members: TeamMember[]; invites: Waiting[]; testInbox: string | null }>(`crm/${encodeURIComponent(id)}/team`),
  ])
  if (!team) return <NoAccess />
  return (
    <Desk person={person.name} crms={crms} current={id}>
      <Team id={id} me={person.id} guest={isGuest(person)} focus={invite !== undefined} crm={crms.find((crm) => crm.id === id)?.name ?? 'this CRM'} {...team} />
    </Desk>
  )
}
