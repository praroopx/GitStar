'use client'

import { useState } from 'react'
import { send } from '../api'

export function SignOut() {
  const [error, setError] = useState<string>()

  async function signOut() {
    const result = await send('POST', 'auth/sign-out', {})
    if ('data' in result) window.location.assign('/sign-in')
    else setError(result.message)
  }

  return (
    <>
      {error && <p role="alert">{error}</p>}
      <button onClick={signOut}>Sign out</button>
    </>
  )
}
