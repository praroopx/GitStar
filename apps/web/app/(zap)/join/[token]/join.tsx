'use client'

import { useState } from 'react'
import { send } from '../../../api'

export function Join({ token, person }: { token: string; person: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  async function join() {
    setBusy(true)
    setError(undefined)
    const result = await send<{ id: string }>('POST', `join/${token}`)
    if ('data' in result) return window.location.assign(`/w/${result.data.id}`)
    setError(result.message)
    setBusy(false)
  }

  return (
    <>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button className="primary" onClick={join} disabled={busy}>
          Join as {person}
        </button>
      </div>
    </>
  )
}
