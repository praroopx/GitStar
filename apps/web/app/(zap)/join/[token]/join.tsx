'use client'

import { useState } from 'react'
import { send } from '../../../api'
import first from '../../first-page/first-page.module.css'
import { useGo } from '../../go'

export function Join({ token, person }: { token: string; person: string }) {
  const { going, go, late } = useGo()
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string>()
  const busy = asking || going

  async function join() {
    if (busy) return
    setAsking(true)
    setError(undefined)
    const result = await send<{ id: string }>('POST', `join/${token}`)
    if ('data' in result) go(`/w/${result.data.id}`)
    else setError(result.message)
    setAsking(false)
  }

  return (
    <>
      {error && <p role="alert">{error}</p>}
      <button className={first.btn} onClick={join} aria-disabled={busy} data-opening={going || undefined}>
        {busy ? 'Opening…' : `Join as ${person}`}
      </button>
      {late}
    </>
  )
}
