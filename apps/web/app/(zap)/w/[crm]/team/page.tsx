import type { Metadata } from 'next'
import type { Role } from '../../../../../../api/src/blueprint'
import { BRAND } from '../../../../brand'
import { NoAccess } from '../../../no-access'
import { get, getCrms, getPerson } from '../../../server'
import { type Invite, Team, type TeamMember } from '../../../team'
import { Top } from '../../../top'

export const metadata: Metadata = { title: `Team, ${BRAND}` }

export default async function TeamPage({ params }: PageProps<'/w/[crm]/team'>) {
  const { crm: id } = await params
  const [person, crms, team] = await Promise.all([
    getPerson(),
    getCrms(),
    get<{ role: Role; members: TeamMember[]; invites: Invite[] }>(`crm/${encodeURIComponent(id)}/team`),
  ])
  if (!team) return <NoAccess />
  return (
    <>
      <Top person={person.name} crms={crms} current={id} />
      <Team id={id} me={person.id} crm={crms.find((crm) => crm.id === id)?.name ?? 'this CRM'} {...team} />
    </>
  )
}
