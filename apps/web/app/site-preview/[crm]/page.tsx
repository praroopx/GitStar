import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import type { Site } from '../../../../api/src/site'
import { get } from '../../(zap)/server'
import { SiteView } from '../../s/site'
import css from '../../s/site.module.css'
import type { PublicSite } from '../../s/types'

export const metadata: Metadata = { title: 'Preview', robots: { index: false } }

// The website as visitors see it, for people in this CRM, published or not. The website page shows it in a frame.
export default async function SitePreview({ params }: PageProps<'/site-preview/[crm]'>) {
  const { crm } = await params
  const website = await get<{ site: Site; slug: string; logo: string | null; forms: PublicSite['forms'] }>(`crm/${encodeURIComponent(crm)}/site`)
  if (!website) notFound()
  return (
    <div className={css.page}>
      <SiteView site={website.site} forms={website.forms} slug={website.slug} logo={website.logo} preview />
    </div>
  )
}
