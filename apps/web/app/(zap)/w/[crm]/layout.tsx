import type { Viewport } from 'next'
import type { ReactNode } from 'react'

// The colour of the frost in desk.module.css, so a phone's own bar continues it.
export const viewport: Viewport = {
  themeColor: '#e3ecf2',
}

export default function CrmLayout({ children }: { children: ReactNode }) {
  return children
}
