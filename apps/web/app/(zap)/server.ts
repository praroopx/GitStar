import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import type { Role } from '../../../api/src/blueprint'

export type CrmName = { id: string; name: string; role: Role; logo: string | null }

// Asks the API as the signed-in person. Undefined means it was not found.
export async function get<T>(path: string, signIn = '/sign-in'): Promise<T | undefined> {
  const cookie = (await headers()).get('cookie') ?? ''
  const response = await fetch(`${process.env.API_URL}/api/${path}`, { headers: { cookie }, cache: 'no-store' })
  if (response.status === 401) redirect(signIn)
  if (response.status === 404) return undefined
  if (!response.ok) throw new Error(`The API answered ${response.status} for ${path}`)
  return response.json()
}

export const findPerson = async () => (await get<{ user: { id: string; name: string; email: string } } | null>('auth/get-session'))?.user

export const getPerson = async (signIn = '/sign-in') => (await findPerson()) ?? redirect(signIn)

export const getCrms = async () => (await get<CrmName[]>('crm')) ?? []
