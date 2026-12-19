'use client'

// Shown when a page can't load, for example because the API is down.
export default function ErrorPage() {
  return (
    <div className="narrow">
      <h1>This page could not load</h1>
      <p role="alert">We could not reach the server. Nothing you saved is lost.</p>
      <div className="actions">
        <button className="primary" onClick={() => window.location.reload()}>
          Try again
        </button>
      </div>
    </div>
  )
}
