import type { Metadata } from 'next'
import { BRAND } from '../../../brand'
import { get, getCrms, getPerson } from '../../server'
import { Top } from '../../top'
import base from '../base.module.css'
import { Building, type Build } from '../building'

export const metadata: Metadata = { title: `Your build | ${BRAND}` }

export default async function BuildPage({ params }: PageProps<'/build/[build]'>) {
  const id = encodeURIComponent((await params).build)
  const [person, crms, build] = await Promise.all([getPerson(), getCrms(), get<Build>(`builds/${id}`)])
  return (
    <div className={`air ${base.page}`}>
      <Top person={person.name} crms={crms} />
      <div className={base.body}>
        {build ? (
          // The time passed comes from here, because the clock of a phone can be minutes wrong.
          <Building loaded={build} passed={Date.now() - Date.parse(build.createdAt)} saved={crms.some((crm) => crm.id === build.id)} />
        ) : (
          <div className={base.notice}>
            <h1>This build was not found</h1>
            <p>The address may be wrong, or it was started from another account.</p>
            <a className={base.button} href="/new">
              Describe your business
            </a>
          </div>
        )}
      </div>
    </div>
  )
}
