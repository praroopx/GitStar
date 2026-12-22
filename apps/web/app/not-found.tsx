import type { Metadata } from 'next'
import './(zap)/look.css'
import './(zap)/base.css'
import './(zap)/street.css'
import { Notice } from './(zap)/frame'
import { BRAND } from './brand'

export const metadata: Metadata = { title: `Page not found, ${BRAND}` }

export default function NotFound() {
  return (
    <Notice title="This page is not here">
      <p>The link may be old, or the address has a typing mistake.</p>
      <a className="button" href="/">
        Go to {BRAND}
      </a>
    </Notice>
  )
}
