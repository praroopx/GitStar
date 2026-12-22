import type { Metadata } from 'next'
import Link from 'next/link'
import { BRAND } from '../../brand'
import { LinkForm } from '../auth-form'
import { Door, TestInbox } from '../auth-page'
import css from '../auth.module.css'
import { comeBack, withNext } from '../come-back'

export const metadata: Metadata = { title: `Forgot your password, ${BRAND}` }

export default async function Forgot({ searchParams }: PageProps<'/forgot'>) {
  const back = comeBack((await searchParams).next)?.path
  return (
    <Door title="Forgot your password?">
      <p className={css.lead}>Type your email, and we send you a link to choose a new one.</p>
      <LinkForm kind="reset" next={back} />
      <TestInbox />
      <div className={css.other}>
        <p>
          Remember it after all? <Link href={withNext('/sign-in', back)}>Sign in</Link>
        </p>
      </div>
    </Door>
  )
}
