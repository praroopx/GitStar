import type { Metadata } from 'next'
import { BRAND } from '../../brand'
import { AuthPage } from '../auth-page'

export const metadata: Metadata = { title: `Sign in, ${BRAND}` }

export default async function SignIn({ searchParams }: PageProps<'/sign-in'>) {
  const { new: signedUp, next } = await searchParams
  return <AuthPage action="sign-in" next={next} signedUp={signedUp !== undefined} />
}
