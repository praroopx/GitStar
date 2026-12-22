import type { Metadata } from 'next'
import { BRAND } from '../../brand'
import base from '../build/base.module.css'
import type { Build } from '../build/building'
import { get, getCrms, getPerson } from '../server'
import { Top } from '../top'
import css from './new.module.css'
import { Ready, type Template } from './ready'
import { Ways } from './ways'
import { Writer } from './writer'

const one = (value: string | string[] | undefined) => (typeof value === 'string' ? value : '')

export async function generateMetadata({ searchParams }: PageProps<'/new'>): Promise<Metadata> {
  const ready = one((await searchParams).start) === 'ready'
  return { title: `${ready ? 'Start from a ready one' : 'Describe your business'} | ${BRAND}` }
}

export default async function New({ searchParams }: PageProps<'/new'>) {
  const query = await searchParams
  const about = one(query.about).slice(0, 10_000)
  const signIn = about ? `/sign-in?next=${encodeURIComponent(`/new?about=${encodeURIComponent(about)}`)}` : one(query.start) === 'ready' ? `/sign-in?next=${encodeURIComponent('/new?start=ready')}` : '/sign-in?next=/new'
  const person = await getPerson(signIn)
  const from = one(query.from)
  const ready = one(query.start) === 'ready'
  const [crms, latest, earlier, templates, own] = await Promise.all([
    getCrms(),
    get<Build | null>('builds'),
    // "Change my description" sends the id of the build, so the text itself is never in the address.
    from ? get<Build>(`builds/${encodeURIComponent(from)}`) : undefined,
    ready ? get<Template[]>('templates') : undefined,
    ready ? get<Template[]>('my-templates') : undefined,
  ])
  const waiting = latest?.status === 'done' && latest.id !== from && !crms.some((crm) => crm.id === latest.id)
  return (
    <div className={`air ${base.page}`}>
      <Top person={person.name} crms={crms} />
      <div className={base.body}>
        <div className={css.new}>
          {latest && (latest.status === 'working' || waiting) && (
            <p className={css.running}>
              <span>{waiting ? 'Your last one is ready, and not kept yet.' : 'Your website and CRM are being built.'}</span>
              <a href={`/build/${latest.id}`}>{waiting ? 'Look at it' : 'See how it is going'}</a>
            </p>
          )}
          <Ways ready={ready} />
          {ready ? <Ready own={own ?? []} ready={templates ?? []} /> : <Writer person={person.id} given={about || earlier?.description || ''} />}
        </div>
      </div>
    </div>
  )
}
