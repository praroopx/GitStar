import type { Metadata } from 'next'
import type { Run, SavedRule } from '../../../../../../api/src/rule'
import type { Blueprint, Role, Teammate } from '../../../../../../api/src/blueprint'
import { BRAND } from '../../../../brand'
import shell from '../../../board/shell.module.css'
import { Desk } from '../../../desk'
import { NoAccess } from '../../../no-access'
import { get, getCrms, getPerson } from '../../../server'
import { Automations } from './automations'

export const metadata: Metadata = { title: `Automations, ${BRAND}` }

export default async function AutomationsPage({ params }: PageProps<'/w/[crm]/automations'>) {
  const { crm: id } = await params
  const [person, crms, crm, saved] = await Promise.all([
    getPerson(),
    getCrms(),
    get<{ role: Role; blueprint: Blueprint; people: Teammate[] }>(`crm/${encodeURIComponent(id)}`),
    get<{ rules: SavedRule[]; runs: Run[] }>(`crm/${encodeURIComponent(id)}/automations`),
  ])
  if (!crm || !saved) return <NoAccess />
  return (
    <Desk person={person.name} crms={crms} current={id}>
      <div className={shell.main}>
        <Automations id={id} me={person.id} owner={crm.role === 'owner'} objects={crm.blueprint.objects} people={crm.people} {...saved} />
      </div>
    </Desk>
  )
}
