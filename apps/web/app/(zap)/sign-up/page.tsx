import Link from 'next/link'
import { AuthForm } from '../auth-form'

export default async function SignUp({ searchParams }: PageProps<'/sign-up'>) {
  const { next } = await searchParams
  // The sign-in page checks that this is an invite link.
  const after = typeof next === 'string' ? `next=${encodeURIComponent(next)}` : ''
  return (
    <div className="narrow">
      <h1>Sign up</h1>
      <AuthForm action="sign-up" button="Create account" next={`/sign-in?new&${after}`} />
      <p>
        Already have an account? <Link href={`/sign-in?${after}`}>Sign in</Link>
      </p>
    </div>
  )
}
