import Link from 'next/link'
import type { Role } from '../../../../../../api/src/blueprint'
import { NoAccess } from '../../../no-access'
import { get, getCrms, getPerson } from '../../../server'
import { type Invite, Team, type TeamMember } from '../../../team'
import { Top } from '../../../top'

export default async function TeamPage({ params }: PageProps<'/w/[crm]/team'>) {
  const { crm: id } = await params
  const [person, crms, team] = await Promise.all([
    getPerson(),
    getCrms(),
    get<{ role: Role; members: TeamMember[]; invites: Invite[] }>(`crm/${encodeURIComponent(id)}/team`),
  ])
  if (!team) return <NoAccess />
  return (
    <div className="narrow wide">
      <Top person={person.name} crms={crms} current={id} />
      <Link href={`/w/${id}`}>← Back to records</Link>
      <h1>Team</h1>
      <Team id={id} me={person.id} {...team} />
    </div>
  )
}
