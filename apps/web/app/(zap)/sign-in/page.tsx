import type { Metadata } from 'next'
import { BRAND } from '../../brand'
import { AuthPage } from '../auth-page'

export const metadata: Metadata = { title: `Sign in, ${BRAND}` }

export default async function SignIn({ searchParams }: PageProps<'/sign-in'>) {
  const { confirmed, reset, next } = await searchParams
  const said =
    reset !== undefined
      ? 'Your new password is saved, and every other sign-in has ended. Sign in with it now.'
      : confirmed !== undefined
        ? 'This link was used already, so your email is confirmed. Sign in to go on.'
        : undefined
  return <AuthPage action="sign-in" next={next} said={said} />
}
