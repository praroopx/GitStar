'use client'

import { usePathname } from 'next/navigation'
import first from './first-page/first-page.module.css'
import { Notice, ShutShop } from './frame'

const title = 'This page could not load'

// Shown when a page can't load, for example because the API is down. It looks like the world the visitor is in.
export default function ErrorPage() {
  const inside = /^\/(w|new|build)(\/|$)/.test(usePathname())
  const say = (
    <>
      <p role="alert">We could not reach the server. Nothing you saved is lost.</p>
      <button className={inside ? 'button' : first.btn} onClick={() => window.location.reload()}>
        Try again
      </button>
    </>
  )
  return inside ? (
    <Notice title={title}>{say}</Notice>
  ) : (
    <ShutShop wall="marigold" title={title}>
      {say}
    </ShutShop>
  )
}
