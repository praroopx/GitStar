import Link from 'next/link'
import { AuthForm } from '../auth-form'

export default async function SignIn({ searchParams }: PageProps<'/sign-in'>) {
  const { new: isNew } = await searchParams
  return (
    <div className="narrow">
      <h1>Sign in</h1>
      {/* Says the same for a taken email, so it doesn't reveal who has an account. */}
      {isNew !== undefined && <p role="status">If that email was new, your account is ready. Sign in to continue.</p>}
      <AuthForm action="sign-in" button="Sign in" next="/" />
      <p>
        New here? <Link href="/sign-up">Sign up</Link>
      </p>
    </div>
  )
}
