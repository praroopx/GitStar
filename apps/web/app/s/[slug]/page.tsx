import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { SiteView } from '../site'
import css from '../site.module.css'
import type { PublicSite } from '../types'

// Visitors have no account, so no cookie is passed on. Next.js asks only once for the title and the page.
async function getSite(slug: string): Promise<PublicSite & { logo: string | null }> {
  const response = await fetch(`${process.env.API_URL}/api/site/${encodeURIComponent(slug)}`, { cache: 'no-store' })
  if (response.status === 404) notFound()
  if (!response.ok) throw new Error(`The API answered ${response.status} for a public site`)
  return response.json()
}

export async function generateMetadata({ params }: PageProps<'/s/[slug]'>): Promise<Metadata> {
  const { site } = await getSite((await params).slug)
  const text = site.sections.find((section) => section.text)?.text.replace(/\s+/g, ' ')
  const description = text && text.length > 160 ? `${[...text].slice(0, 159).join('')}…` : text
  return { title: site.title, description, openGraph: { title: site.title, description } }
}

export default async function SitePage({ params }: PageProps<'/s/[slug]'>) {
  const { slug } = await params
  return (
    <div className={css.page}>
      <SiteView {...await getSite(slug)} slug={slug} />
    </div>
  )
}
