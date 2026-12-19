import type { Metadata } from 'next'
import { type Draft, toBlueprint } from '../../../../api/src/blueprint'
import { type DraftSite, toSite } from '../../../../api/src/site'
import { get } from '../../(zap)/server'
import { SiteView } from '../../s/site'
import css from '../../s/site.module.css'
import type { PublicSite } from '../../s/types'

export const metadata: Metadata = { title: 'Preview', robots: { index: false } }

// The website of a build that is not saved yet, drawn as visitors would see it. Only for the person who started the build.
export default async function PreviewPage({ params }: PageProps<'/preview/[build]'>) {
  const { build } = await params
  const found = await get<{ draft?: Draft; site?: DraftSite }>(`builds/${encodeURIComponent(build)}`)
  const ready = found?.draft && found.site && draw(found.draft, found.site)
  return (
    <div className={css.page}>
      {typeof ready === 'object' ? (
        <SiteView {...ready} slug="" preview />
      ) : (
        <div className={css.missing} style={{ fontFamily: 'system-ui' }}>
          <h1>No preview</h1>
          <p>{ready || 'This website was not found, or it is not finished yet.'}</p>
        </div>
      )}
    </div>
  )
}

function draw(draft: Draft, wanted: DraftSite): PublicSite | string {
  const { blueprint } = toBlueprint(draft)
  let site
  try {
    site = toSite(wanted, blueprint)
  } catch (error) {
    // The API refuses to save such a website for the same reason.
    return `${(error as Error).message}, so this website can’t be shown or saved. Please change your description and build it again.`
  }
  const forms = site.sections.flatMap(({ form }) => {
    if (!form) return []
    const fields = blueprint.objects.find((o) => o.id === form.objectId)!.fields
    // The same fields, order and required marks that visitors get from the API (fieldsOf in sites.ts).
    const asked = [...new Set([fields[0]!.id, ...form.fieldIds])].flatMap((id) => fields.find((f) => f.id === id && f.type !== 'person') ?? [])
    const contacts = asked.filter((f) => f.type === 'phone' || f.type === 'email')
    return [[form.id, asked.map((field, i) => ({ ...field, required: i === 0 || (contacts.length === 1 && contacts[0] === field) }))] as const]
  })
  return { site, forms: Object.fromEntries(forms) }
}
