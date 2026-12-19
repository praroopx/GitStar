import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import type { Blueprint, CrmRecord } from '../../api/src/blueprint'
import { Crm } from './crm'
import { Describe } from './describe'

export default async function Home({ searchParams }: PageProps<'/'>) {
  const cookie = (await headers()).get('cookie') ?? ''
  async function get<T>(path: string): Promise<T> {
    const response = await fetch(`${process.env.API_URL}/api/${path}`, { headers: { cookie }, cache: 'no-store' })
    if (response.status === 401) redirect('/sign-in')
    if (!response.ok) throw new Error(`The API answered ${response.status} for ${path}`)
    return response.json()
  }

  const [session, crm] = await Promise.all([
    get<{ user: { name: string } } | null>('auth/get-session'),
    get<{ name: string; blueprint: Blueprint } | null>('crm'),
  ])
  if (!session) redirect('/sign-in')
  if (!crm) return <Describe person={session.user.name} />

  const { object: wanted, view } = await searchParams
  const { objects } = crm.blueprint
  const object = objects.find((o) => o.id === wanted) ?? objects[0]!
  const records = await get<CrmRecord[]>(`crm/records?object=${object.id}`)
  return (
    <Crm
      key={object.id}
      name={crm.name}
      person={session.user.name}
      objects={objects}
      object={object}
      board={object.stages.length > 0 && view !== 'table'}
      loaded={records}
    />
  )
}
