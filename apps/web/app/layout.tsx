import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { BRAND } from './brand'

export const metadata: Metadata = { title: BRAND }

// From one page to the next, only the awning moves, and the rest changes at once.
// Every page needs this before its first frame, or the browser reports an error, so it can't be in a style sheet.
const turnPage = `@media (prefers-reduced-motion: no-preference) {
  @view-transition { navigation: auto }
  ::view-transition-group(root), ::view-transition-new(root) { animation: none }
  ::view-transition-old(root) { display: none }
}`

// No other styles here: our own pages get theirs in (zap)/layout.tsx, and customers' websites in s/ bring their own.
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <style>{turnPage}</style>
      </head>
      <body>
        <main>{children}</main>
      </body>
    </html>
  )
}
