import type { Metadata } from 'next'
import { headers } from 'next/headers'
import type { Blueprint, Role } from '../../../../../../api/src/blueprint'
import type { Site } from '../../../../../../api/src/site'
import { BRAND } from '../../../../brand'
import type { FormField } from '../../../../s/types'
import shell from '../../../board/shell.module.css'
import { Desk } from '../../../desk'
import { NoAccess } from '../../../no-access'
import { get, getCrms, getPerson } from '../../../server'
import { NoWebsite, Website } from './website'

export const metadata: Metadata = { title: `Website, ${BRAND}` }

export default async function SitePage({ params }: PageProps<'/w/[crm]/site'>) {
  const { crm: id } = await params
  const [person, crms, crm, website, head] = await Promise.all([
    getPerson(),
    getCrms(),
    get<{ role: Role; blueprint: Blueprint }>(`crm/${encodeURIComponent(id)}`),
    get<{ site: Site; slug: string; published: boolean; offline: boolean; forms: Record<string, FormField[]> }>(`crm/${encodeURIComponent(id)}/site`),
    headers(),
  ])
  if (!crm) return <NoAccess />

  const { objects } = crm.blueprint
  const forms = (website?.site.sections ?? []).flatMap(({ heading, form }) => {
    const kind = objects.findIndex((o) => o.id === form?.objectId)
    const object = objects[kind]
    if (!form || !object) return []
    // New leads always start at the first stage, see sites.ts in the API. Visitors are not asked for a teammate.
    const asks = (website!.forms[form.id] ?? []).filter((f) => f.type !== 'person').map((f) => f.name)
    return [{ id: form.id, heading, kind, makes: object.plural, objectId: object.id, stage: object.stages[0]?.name, asks }]
  })
  return (
    <Desk person={person.name} crms={crms} current={id}>
      <div className={shell.main}>
        {website ? (
          <Website
            id={id}
            title={website.site.title}
            owner={crm.role === 'owner'}
            published={website.published}
            offline={website.offline}
            contact={process.env.CONTACT_EMAIL}
            address={`${head.get('x-forwarded-proto') ?? 'https'}://${head.get('host')}/s/${website.slug}`}
            forms={forms}
            without={objects.filter((o) => !forms.some((f) => f.objectId === o.id)).map((o) => o.plural)}
          />
        ) : (
          <NoWebsite id={id} />
        )}
      </div>
    </Desk>
  )
}
