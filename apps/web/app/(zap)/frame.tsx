import type { ReactNode } from 'react'
import { BRAND } from '../brand'
import css from './frame.module.css'

// The page for anyone who is not inside a CRM: the name at the top, then the page.
export function Frame({ children }: { children: ReactNode }) {
  return (
    <div className={`air ${css.frame}`}>
      <header>
        <a href="/" className={css.wordmark}>
          {BRAND}
        </a>
      </header>
      {children}
    </div>
  )
}

// One thing to say in big letters, and what to do about it.
export function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Frame>
      <div className={css.notice}>
        <h1>{title}</h1>
        {children}
      </div>
    </Frame>
  )
}
