import { redirect } from 'next/navigation'
import type { Blueprint, CrmRecord, Role, Teammate } from '../../../../api/src/blueprint'
import { Crm } from '../../crm'
import { get, getCrms, getPerson } from '../../server'
import { Top } from '../../top'

export default async function CrmPage({ params, searchParams }: PageProps<'/w/[crm]'>) {
  const { crm: id } = await params
  const [person, crms, crm] = await Promise.all([
    getPerson(),
    getCrms(),
    get<{ role: Role; blueprint: Blueprint; people: Teammate[] }>(`crm/${encodeURIComponent(id)}`),
  ])
  // Not theirs, or no longer theirs.
  if (!crm) redirect('/')

  const { object: wanted, view } = await searchParams
  const { objects } = crm.blueprint
  const object = objects.find((o) => o.id === wanted) ?? objects[0]!
  const records = (await get<CrmRecord[]>(`crm/${id}/records?object=${object.id}`)) ?? redirect('/')
  return (
    <div className="crm">
      <Top person={person.name} crms={crms} current={id} />
      <Crm
        key={object.id}
        id={id}
        canEdit={crm.role !== 'viewer'}
        people={crm.people}
        objects={objects}
        object={object}
        board={object.stages.length > 0 && view !== 'table'}
        loaded={records}
      />
    </div>
  )
}
