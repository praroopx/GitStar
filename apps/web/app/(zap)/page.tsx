import type { Metadata, Viewport } from 'next'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { BRAND } from '../brand'
import { FirstPage } from './first-page/first-page'
import { get, getCrms } from './server'

const title = `${BRAND}: your words, built into a website and a CRM`
const description = 'Write how your business works. In a few minutes you get a website that brings in leads, and a CRM that keeps track of them, made from your own words.'
export const metadata: Metadata = { title, description, openGraph: { title, description, siteName: BRAND, type: 'website' } }
export const viewport: Viewport = { themeColor: '#0f5f48' }

export default async function Home() {
  // Without a sign-in cookie the API is not asked at all, so a visitor gets this page even when the API is down.
  const mayBeSignedIn = (await cookies()).getAll().some(({ name }) => name.endsWith('session_token'))
  // Asked first, because an old cookie would send getCrms to the sign-in page.
  if (mayBeSignedIn && (await get('auth/get-session'))) {
    const [newest] = await getCrms()
    redirect(newest ? `/w/${newest.id}` : '/new')
  }
  return <FirstPage />
}
