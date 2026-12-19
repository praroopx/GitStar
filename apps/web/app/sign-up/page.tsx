import Link from 'next/link'
import { AuthForm } from '../auth-form'

export default function SignUp() {
  return (
    <div className="narrow">
      <h1>Sign up</h1>
      <AuthForm action="sign-up" button="Create account" next="/sign-in?new" />
      <p>
        Already have an account? <Link href="/sign-in">Sign in</Link>
      </p>
    </div>
  )
}
