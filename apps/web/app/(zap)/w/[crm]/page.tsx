import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import type { Blueprint, CrmRecord, Role, Teammate } from '../../../../../api/src/blueprint'
import { BRAND } from '../../../brand'
import { foldsCookie, readFolds } from '../../board/folds'
import shell from '../../board/shell.module.css'
import { Crm } from '../../crm'
import { Desk } from '../../desk'
import { NoAccess } from '../../no-access'
import { get, getCrms, getPerson } from '../../server'
import { DemoNote, isGuest } from './demo-note'

export const metadata: Metadata = { title: `Leads, ${BRAND}` }

export default async function CrmPage({ params, searchParams }: PageProps<'/w/[crm]'>) {
  const { crm: id } = await params
  const [person, crms, crm] = await Promise.all([
    getPerson(),
    getCrms(),
    get<{ role: Role; blueprint: Blueprint; people: Teammate[]; counts: Record<string, number> }>(`crm/${encodeURIComponent(id)}`),
  ])
  if (!crm) return <NoAccess />

  const { object: wanted, view } = await searchParams
  const { objects } = crm.blueprint
  const object = objects.find((o) => o.id === wanted) ?? objects[0]!
  const loaded = (await get<CrmRecord[]>(`crm/${id}/records?object=${object.id}`)) ?? []
  return (
    <Desk person={person.name} crms={crms} current={id} fixed>
      <div className={shell.main}>
        {/* A guest can also be on the team of a real business, and that CRM is not deleted. */}
        {crm.role === 'owner' && isGuest(person) && <DemoNote />}
        <Crm
          key={object.id}
          id={id}
          canEdit={crm.role !== 'viewer'}
          people={crm.people}
          objects={objects}
          object={object}
          counts={objects.map((o) => crm.counts[o.id] ?? 0)}
          board={object.stages.length > 0 && view !== 'table'}
          folds={readFolds((await cookies()).get(foldsCookie)?.value)}
          loaded={loaded}
        />
      </div>
    </Desk>
  )
}
