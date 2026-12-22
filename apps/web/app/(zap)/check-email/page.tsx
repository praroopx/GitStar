import type { Metadata } from 'next'
import Link from 'next/link'
import { BRAND } from '../../brand'
import { SentTo } from '../auth-form'
import { Door, TestInbox } from '../auth-page'
import css from '../auth.module.css'
import { comeBack, withNext } from '../come-back'

export const metadata: Metadata = { title: `Check your email, ${BRAND}` }

// After signing up. It says the same for an address that already has an account, which gets another email.
export default async function CheckEmail({ searchParams }: PageProps<'/check-email'>) {
  const { again, next } = await searchParams
  const back = comeBack(next)?.path
  return (
    <Door title="Check your email">
      <SentTo again={again !== undefined} next={back} />
      <TestInbox />
      <div className={css.other}>
        <p>
          Wrong address? <Link href={withNext('/sign-up', back)}>Sign up again</Link>
        </p>
        <p>
          Confirmed already? <Link href={withNext('/sign-in', back)}>Sign in</Link>
        </p>
      </div>
    </Door>
  )
}
