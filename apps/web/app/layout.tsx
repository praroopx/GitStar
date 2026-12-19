import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { BRAND } from './brand'

export const metadata: Metadata = { title: BRAND }

// No styles here: our own pages get theirs in (zap)/layout.tsx, and customers' websites in s/ bring their own.
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <main>{children}</main>
      </body>
    </html>
  )
}
