'use client'

import type { ReactNode } from 'react'

export function DemoButton({ className, children }: { template?: string; className?: string; children: ReactNode }) {
  return (
    <button type="button" className={className}>
      {children}
    </button>
  )
}
