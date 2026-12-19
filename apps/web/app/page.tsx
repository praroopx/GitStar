import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { SignOut } from './sign-out'

export default async function Home() {
  const cookie = (await headers()).get('cookie') ?? ''
  const response = await fetch(`${process.env.API_URL}/api/auth/get-session`, { headers: { cookie }, cache: 'no-store' })
  if (!response.ok) throw new Error(`The API answered ${response.status} when asked who is signed in`)
  const session: { user: { name: string } } | null = await response.json()
  if (!session) redirect('/sign-in')

  return (
    <>
      <h1>Hello, {session.user.name}</h1>
      <p>Only you can see this page.</p>
      <SignOut />
    </>
  )
}
