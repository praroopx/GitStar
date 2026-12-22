'use client'

import { type ReactNode, useState } from 'react'
import { send } from '../api'
import { useLive } from './first-page/live'
import { useGo } from './go'

type Props = { template?: string; className?: string; children: ReactNode }

// Makes a CRM to look around in, without an account. While it works, the button has aria-busy="true".
export function DemoButton({ template = 'coaching', className, children }: Props) {
  const live = useLive()
  const { going, go, late } = useGo()
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string>()
  const busy = asking || going

  async function open() {
    if (busy) return
    setAsking(true)
    setError(undefined)
    const result = await send<{ id: string }>('POST', 'demo', { template })
    if ('data' in result) go(`/w/${result.data.id}`)
    else setError(result.message)
    setAsking(false)
  }

  return (
    <>
      {/* Not `disabled` while it works, because that takes the keyboard's place on the page away. */}
      <button type="button" className={className} onClick={open} disabled={!live} aria-disabled={busy} aria-busy={busy} data-opening={going || undefined}>
        {busy ? 'Opening the demo…' : children}
      </button>
      {error && <p role="alert">The demo did not open. {error}</p>}
      {late}
    </>
  )
}
