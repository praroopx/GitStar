import type { Viewport } from 'next'
import type { ReactNode } from 'react'
import './look.css'
import './base.css'
import './globals.css'

// The colour of --mat in look.css, so a phone's own bar continues ours.
export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#0f5f48' },
    { media: '(prefers-color-scheme: dark)', color: '#0b4737' },
  ],
}

export default function ZapLayout({ children }: { children: ReactNode }) {
  return children
}
