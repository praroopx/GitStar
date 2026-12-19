import type { Metadata } from 'next'
import { BRAND } from '../../brand'
import { AuthPage } from '../auth-page'

export const metadata: Metadata = { title: `Create your account, ${BRAND}` }

export default async function SignUp({ searchParams }: PageProps<'/sign-up'>) {
  const { next } = await searchParams
  return <AuthPage action="sign-up" next={next} />
}
