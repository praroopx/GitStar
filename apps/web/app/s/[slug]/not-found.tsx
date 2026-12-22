import type { Metadata } from 'next'
import { fonts } from '../fonts'
import css from '../site.module.css'

export const metadata: Metadata = { title: 'Website not found' }

export default function SiteNotFound() {
  return (
    <div className={`${css.page} ${css.missing} ${fonts.calm}`}>
      <h1>This website is not here</h1>
      <p>The link may be wrong, or the website was taken offline.</p>
    </div>
  )
}
