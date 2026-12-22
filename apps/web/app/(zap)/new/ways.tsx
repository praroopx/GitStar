'use client'

import Link, { useLinkStatus } from 'next/link'
import css from './new.module.css'

// The two ways to start. Each has its own address, so the Back button works.
export function Ways({ ready }: { ready: boolean }) {
  return (
    <nav className={css.ways} aria-label="How to start">
      <Link href="/new" aria-current={ready ? undefined : 'page'}>
        <Way name="Describe it" />
      </Link>
      <Link href="/new?start=ready" aria-current={ready ? 'page' : undefined}>
        <Way name="Use a ready one" />
      </Link>
    </nav>
  )
}

// The white tile goes to the way you chose at once, also when the page takes longer.
const Way = ({ name }: { name: string }) => <span data-going={useLinkStatus().pending || undefined}>{name}</span>
