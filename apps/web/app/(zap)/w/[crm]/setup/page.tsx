import type { Metadata } from 'next'
import type { Blueprint, Role } from '../../../../../../api/src/blueprint'
import type { Version } from '../../../../../../api/src/change'
import { BRAND } from '../../../../brand'
import shell from '../../../board/shell.module.css'
import { Desk } from '../../../desk'
import { NoAccess } from '../../../no-access'
import { get, getCrms, getPerson } from '../../../server'
import { Setup } from './setup'

export const metadata: Metadata = { title: `Setup, ${BRAND}` }

export default async function SetupPage({ params }: PageProps<'/w/[crm]/setup'>) {
  const { crm: id } = await params
  const [person, crms, crm, versions] = await Promise.all([
    getPerson(),
    getCrms(),
    get<{ name: string; logo: string | null; role: Role; blueprint: Blueprint }>(`crm/${encodeURIComponent(id)}`),
    get<Version[]>(`crm/${encodeURIComponent(id)}/versions`),
  ])
  if (!crm || !versions) return <NoAccess />
  return (
    <Desk person={person.name} crms={crms} current={id}>
      <div className={shell.main}>
        <Setup id={id} name={crm.name} logo={crm.logo} owner={crm.role === 'owner'} blueprint={crm.blueprint} versions={versions} />
      </div>
    </Desk>
  )
}
