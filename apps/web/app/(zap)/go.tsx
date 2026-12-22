'use client'

import { useEffect, useState } from 'react'

// Opens a page inside. It is a full page load, so nothing cached from before signing in is shown.
// Show `late` near the button: if the page doesn't come, it is a link to it, so nobody stands at an open door.
export function useGo() {
  const [to, setTo] = useState<string>()
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    if (!to) return
    const timer = setTimeout(() => setSlow(true), 8000)
    // The browser's back button can bring this page back exactly as it was left. Then it must work again.
    const again = ({ persisted }: PageTransitionEvent) => {
      if (!persisted) return
      setTo(undefined)
      setSlow(false)
    }
    window.addEventListener('pageshow', again)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pageshow', again)
    }
  }, [to])

  function go(path: string) {
    setTo(path)
    window.location.assign(path)
  }

  const late = slow && (
    <p role="status">
      This takes longer than usual. <a href={to}>Open it again</a>
    </p>
  )
  return { going: to !== undefined, go, late }
}
