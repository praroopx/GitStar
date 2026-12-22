import type { Metadata } from 'next'
import { BRAND } from '../../brand'
import type { PublicSite } from '../../s/types'
import first from '../first-page/first-page.module.css'
import { Shop, ShutShop } from '../frame'
import { get } from '../server'
import { ReportForm } from './report-form'
import css from './report.module.css'

export const metadata: Metadata = { title: `Report a website, ${BRAND}`, robots: { index: false } }

export default async function ReportPage({ searchParams }: PageProps<'/report'>) {
  const { site: slug } = await searchParams
  const found = typeof slug === 'string' && slug ? await get<PublicSite>(`site/${encodeURIComponent(slug)}`) : undefined
  // The same for one that never existed and one that is not published, like the page of the website itself.
  if (!found)
    return (
      <ShutShop title="There is no website to report here">
        <p>It may already be offline. To report another one, open it and press “Report this website” at its foot.</p>
        <a className={first.btn} href="/">
          Go to {BRAND}
        </a>
      </ShutShop>
    )
  return (
    <Shop title="Report this website">
      <div className={css.sheet}>
        <ReportForm slug={slug as string} title={found.site.title} />
        <aside>
          <h2>What happens then</h2>
          <p>Your report goes to the people who run {BRAND}. They can take the website offline.</p>
          <p>The owner of the website can’t see it, and is not told who sent it.</p>
          <p>
            It does not delete what you sent through a form there. <a href="/privacy#visitors">How to do that</a>
          </p>
        </aside>
      </div>
    </Shop>
  )
}
