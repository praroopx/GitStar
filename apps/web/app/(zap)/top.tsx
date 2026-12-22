'use client'

import { useState } from 'react'
import { BRAND } from '../brand'
import { initials } from './board/dates'
import type { CrmName } from './server'
import { SignOut } from './sign-out'
import css from './top.module.css'

export type Named = CrmName & { logo?: string | null }

// The bar on the pages outside a CRM: go to one, see who you are, sign out. Inside a CRM, see desk.tsx.
export function Top({ person, crms }: { person: string; crms: Named[] }) {
  return (
    <header className={css.bar}>
      <a href="#after-bar" className={css.skip}>
        Skip to the page
      </a>
      <div className={css.in}>
        <a href="/" className={css.wordmark}>
          {BRAND}
        </a>
        {crms.length > 0 && <Crms crms={crms} name="Your CRMs" />}
        <Account person={person} />
      </div>
      <span id="after-bar" tabIndex={-1} />
    </header>
  )
}

export function Account({ person }: { person: string }) {
  return (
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
  )
}

export function Crms({ crms, current, name }: { crms: Named[]; current?: string; name: string }) {
  const [find, setFind] = useState('')
  const found = crms.filter((crm) => crm.name.toLowerCase().includes(find.trim().toLowerCase()))
  const open = crms.find((crm) => crm.id === current)
  const drawn = crms.some((crm) => crm.logo)
  return (
    <div className={css.switcher}>
      <button popoverTarget="crms" aria-label={current ? `${name}, switch CRM` : undefined} title={name}>
        {open?.logo && <img key={open.logo} src={open.logo} alt="" />}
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
                {/* With one logo in the list, the others get their letters, so the names stay in line. */}
                {drawn && (crm.logo ? <img src={crm.logo} alt="" /> : <i aria-hidden="true">{initials(crm.name)}</i>)}
                <span>{crm.name}</span>
              </a>
            </li>
          ))}
        </ul>
        {found.length === 0 && <p role="status">No CRM has that name.</p>}
        {open && (
          <a href={`/w/${open.id}/setup`} className={css.setup}>
            {open.role === 'owner' ? 'Change this CRM' : 'What was changed'}
          </a>
        )}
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
