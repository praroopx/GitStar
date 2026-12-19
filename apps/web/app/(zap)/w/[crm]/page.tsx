import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import type { Blueprint, CrmRecord, Role, Teammate } from '../../../../../api/src/blueprint'
import { BRAND } from '../../../brand'
import { foldsCookie, readFolds } from '../../board/folds'
import shell from '../../board/shell.module.css'
import { Crm } from '../../crm'
import { NoAccess } from '../../no-access'
import { get, getCrms, getPerson } from '../../server'
import { Top } from '../../top'

export const metadata: Metadata = { title: `Leads, ${BRAND}` }

export default async function CrmPage({ params, searchParams }: PageProps<'/w/[crm]'>) {
  const { crm: id } = await params
  const [person, crms, crm] = await Promise.all([
    getPerson(),
    getCrms(),
    get<{ role: Role; blueprint: Blueprint; people: Teammate[] }>(`crm/${encodeURIComponent(id)}`),
  ])
  if (!crm) return <NoAccess />

  const { object: wanted, view } = await searchParams
  const { objects } = crm.blueprint
  const object = objects.find((o) => o.id === wanted) ?? objects[0]!
  // shortcut: loads every kind of lead to show how many there are, ask the API for the counts when it can give them
  const all = await Promise.all(objects.map((o) => get<CrmRecord[]>(`crm/${id}/records?object=${o.id}`)))
  return (
    <div className={`${shell.page} ${shell.fixed}`}>
      <Top person={person.name} crms={crms} current={id} />
      <div className={shell.main}>
        <Crm
          key={object.id}
          id={id}
          canEdit={crm.role !== 'viewer'}
          people={crm.people}
          objects={objects}
          object={object}
          counts={all.map((records) => records?.length ?? 0)}
          board={object.stages.length > 0 && view !== 'table'}
          folds={readFolds((await cookies()).get(foldsCookie)?.value)}
          loaded={all[objects.indexOf(object)] ?? []}
        />
      </div>
    </div>
  )
}
