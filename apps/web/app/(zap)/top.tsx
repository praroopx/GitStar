'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { BRAND } from '../brand'
import type { CrmName } from './server'
import { SignOut } from './sign-out'
import css from './top.module.css'

const pages = { '': 'Leads', '/site': 'Website', '/team': 'Team' }

// The bar on every page: switch CRM, go to its pages, see who you are, sign out.
export function Top({ person, crms, current }: { person: string; crms: CrmName[]; current?: string }) {
  const path = usePathname()
  const name = crms.find((crm) => crm.id === current)?.name ?? 'Your CRMs'
  return (
    <header className={css.bar}>
      <a href="#after-bar" className={css.skip}>
        Skip to the page
      </a>
      <div className={css.in}>
        <a href="/" className={css.wordmark}>
          {BRAND}
        </a>
        {crms.length > 0 && <Crms crms={crms} current={current} name={name} />}
        {current && (
          <nav className={css.pages} aria-label={name}>
            {Object.entries(pages).map(([page, label]) => {
              const href = `/w/${current}${page}`
              return (
                <Link key={page} href={href} aria-current={path === href ? 'page' : undefined}>
                  {label}
                </Link>
              )
            })}
          </nav>
        )}
        <div className={css.account}>
          <button popoverTarget="account" aria-label={`${person}, your account`}>
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <path d="M10 10.5a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5ZM3 17.5c.8-2.7 3.5-4.25 7-4.25s6.2 1.55 7 4.25" />
            </svg>
            <span>{person}</span>
            <Arrow />
          </button>
          <div id="account" popover="auto" className={css.menu}>
            <p>
              Signed in as <strong>{person}</strong>
            </p>
            <SignOut />
          </div>
        </div>
      </div>
      <span id="after-bar" tabIndex={-1} />
    </header>
  )
}

function Crms({ crms, current, name }: { crms: CrmName[]; current?: string; name: string }) {
  const [find, setFind] = useState('')
  const found = crms.filter((crm) => crm.name.toLowerCase().includes(find.trim().toLowerCase()))
  return (
    <div className={css.switcher}>
      <button popoverTarget="crms" aria-label={current ? `${name}, switch CRM` : undefined} title={name}>
        <span>{name}</span>
        <Arrow />
      </button>
      <nav
        id="crms"
        popover="auto"
        className={css.menu}
        aria-label="Your CRMs"
        onToggle={(event) => {
          if (event.newState === 'open') event.currentTarget.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
        }}
      >
        {/* Fewer fit on a phone without looking for one. */}
        {crms.length > 7 && (
          <input type="search" aria-label="Find a CRM" placeholder="Find a CRM" value={find} onChange={(event) => setFind(event.target.value)} />
        )}
        <ul>
          {found.map((crm) => (
            <li key={crm.id}>
              <a href={`/w/${crm.id}`} aria-current={crm.id === current ? 'true' : undefined}>
                {crm.name}
              </a>
            </li>
          ))}
        </ul>
        {found.length === 0 && <p role="status">No CRM has that name.</p>}
        <a href="/new" className={css.new}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M8 2v12M2 8h12" />
          </svg>
          New CRM
        </a>
      </nav>
    </div>
  )
}

const Arrow = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
    <path d="M2 4l4 4 4-4" />
  </svg>
)
