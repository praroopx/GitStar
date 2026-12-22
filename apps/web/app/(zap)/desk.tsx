'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { BRAND } from '../brand'
// First, so the styles of the desk win over them.
import shell from './board/shell.module.css'
import top from './top.module.css'
import css from './desk.module.css'
import type { CrmName } from './server'
import { Account, Crms } from './top'

const pages = [
  { path: '', label: 'Leads', icon: 'M4.5 4.5h4v15h-4zM10.5 4.5h4v9.5h-4zM16.5 4.5h3.5v12h-3.5z' },
  { path: '/site', label: 'Website', icon: 'M3.5 5.5h17v13h-17zM3.5 9.5h17M6.2 7.5h.1M8.7 7.5h.1' },
  { path: '/automations', label: 'Automations', icon: 'M13 3.5 5.5 13.5h5.5L10 20.5l7.5-10H12z' },
  { path: '/team', label: 'Team', icon: 'M9 11a3.25 3.25 0 1 0 0-6.5A3.25 3.25 0 0 0 9 11ZM3 19c.6-3 2.9-4.75 6-4.75S14.4 16 15 19M15.5 4.9a3.25 3.25 0 0 1 0 5.8M17.4 14.8c1.9.6 3.1 2 3.6 4.2' },
  { path: '/setup', label: 'Setup', icon: 'M3.5 7.5h9.5M18 7.5h2.5M15.5 5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM3.5 16.5H6M11 16.5h9.5M8.5 14a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z' },
]

type Props = { person: string; crms: CrmName[]; current: string; fixed?: boolean; children: ReactNode }

// The frosted window around every page of a CRM: the icons, which CRM it is, who you are, and the page.
export function Desk({ person, crms, current, fixed, children }: Props) {
  const path = usePathname()
  const crm = crms.find((crm) => crm.id === current)
  const name = crm?.name ?? 'Your CRMs'
  return (
    <div className={`air ${shell.page} ${css.desk} ${fixed ? shell.fixed : ''}`}>
      <a href="#after-bar" className={css.skip}>
        Skip to the page
      </a>
      <div className={css.window}>
        <header className={`${top.bar} ${css.top}`}>
          <Crms crms={crms} current={current} name={name} />
          <div className={css.right}>
            {crm?.role === 'owner' && path !== `/w/${current}/team` && (
              <Link href={`/w/${current}/team?invite`} className={css.invite}>
                <Glyph d="M9.5 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM3 19.5c.6-3.2 3-5 6.5-5s5.9 1.8 6.5 5M18.5 7v6M15.5 10h6" />
                Invite
              </Link>
            )}
            <Account person={person} />
          </div>
        </header>
        <nav className={css.rail} aria-label={name}>
          <a href="/" className={css.mark} aria-label={BRAND} title={BRAND}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 5h12L6 19h12" />
            </svg>
          </a>
          {pages.map(({ path: page, label, icon }) => {
            const href = `/w/${current}${page}`
            return (
              <Link key={page} href={href} data-page={label} aria-current={path === href ? 'page' : undefined}>
                <Glyph d={icon} />
                {label}
              </Link>
            )
          })}
          <a href="/new" className={css.new}>
            <Glyph d="M12 5v14M5 12h14" />
            New CRM
          </a>
        </nav>
        <div id="after-bar" tabIndex={-1} className={css.body}>
          {children}
        </div>
      </div>
    </div>
  )
}

const Glyph = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={d} />
  </svg>
)
