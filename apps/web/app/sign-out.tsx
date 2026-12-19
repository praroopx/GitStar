'use client'

import { useState } from 'react'
import { post } from './auth'

export function SignOut() {
  const [error, setError] = useState<string>()

  async function signOut() {
    const problem = await post('sign-out')
    if (problem) setError(problem)
    else window.location.assign('/sign-in')
  }

  return (
    <>
      {error && <p role="alert">{error}</p>}
      <button onClick={signOut}>Sign out</button>
    </>
  )
}
