import type { Metadata } from 'next'
import Link from 'next/link'
import { BRAND } from '../../brand'
import { LinkForm, NewPasswordForm } from '../auth-form'
import { Door, TestInbox } from '../auth-page'
import css from '../auth.module.css'
import { comeBack, withNext } from '../come-back'

export const metadata: Metadata = { title: `Choose a new password, ${BRAND}` }

// Where the link in the email ends. The API adds the token, or an error when the link is old or was used.
export default async function NewPassword({ searchParams }: PageProps<'/new-password'>) {
  const { token, next } = await searchParams
  const back = comeBack(next)?.path
  const works = typeof token === 'string'
  return (
    <Door title={works ? 'Choose a new password' : 'This link does not work'}>
      {works ? (
        <>
          <p className={css.lead}>When you save it, every device that is signed in to your account is signed out.</p>
          <NewPasswordForm token={token} next={back} />
        </>
      ) : (
        <>
          <p className={css.lead}>It was used already, or is older than 1 hour. Get a new one here.</p>
          <LinkForm kind="reset" next={back} />
          <TestInbox />
        </>
      )}
      <div className={css.other}>
        <p>
          Know your password? <Link href={withNext('/sign-in', back)}>Sign in</Link>
        </p>
      </div>
    </Door>
  )
}
