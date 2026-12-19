import Link from 'next/link'
import type { CrmName } from './server'
import { SignOut } from './sign-out'

// The bar on every page: switch CRM, see who you are, sign out.
export function Top({ person, crms, current }: { person: string; crms: CrmName[]; current?: string }) {
  const name = crms.find((crm) => crm.id === current)?.name ?? 'New CRM'
  return (
    <header className="top">
      {crms.length > 0 && (
        <>
          <button className="switcher" popoverTarget="crms">
            {name}
          </button>
          <nav id="crms" popover="auto" aria-label="Your CRMs">
            {crms.map((crm) => (
              <a key={crm.id} href={`/w/${crm.id}`} aria-current={crm.id === current ? 'page' : undefined}>
                {crm.name}
              </a>
            ))}
            <a href="/new">+ New CRM</a>
          </nav>
        </>
      )}
      {current && <Link href={`/w/${current}/team`}>Team</Link>}
      <div className="me">
        <span>{person}</span>
        <SignOut />
      </div>
    </header>
  )
}
