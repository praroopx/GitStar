'use client'

import { Notice } from './frame'

// Shown when a page can't load, for example because the API is down.
export default function ErrorPage() {
  return (
    <Notice title="This page could not load">
      <p role="alert">We could not reach the server. Nothing you saved is lost.</p>
      <button className="button" onClick={() => window.location.reload()}>
        Try again
      </button>
    </Notice>
  )
}
