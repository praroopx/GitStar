import Link from 'next/link'
import { AuthForm } from '../auth-form'

export default async function SignIn({ searchParams }: PageProps<'/sign-in'>) {
  const { new: isNew, next } = await searchParams
  // Only invite links, so a crafted address can't send people to another website.
  const invite = typeof next === 'string' && /^\/join\/[\w-]+$/.test(next) ? next : undefined
  return (
    <div className="narrow">
      <h1>Sign in</h1>
      {/* Says the same for a taken email, so it doesn't reveal who has an account. */}
      {isNew !== undefined && <p role="status">If that email was new, your account is ready. Sign in to continue.</p>}
      {invite && isNew === undefined && <p role="status">Sign in, or sign up first, to open your invite.</p>}
      <AuthForm action="sign-in" button="Sign in" next={invite ?? '/'} />
      <p>
        New here? <Link href={invite ? `/sign-up?next=${invite}` : '/sign-up'}>Sign up</Link>
      </p>
    </div>
  )
}
