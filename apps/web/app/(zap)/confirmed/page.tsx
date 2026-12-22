import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { BRAND } from '../../brand'
import { LinkForm } from '../auth-form'
import { Door, TestInbox } from '../auth-page'
import css from '../auth.module.css'
import { comeBack, withNext } from '../come-back'
import { findPerson } from '../server'
import { isGuest } from '../w/[crm]/demo-note'

export const metadata: Metadata = { title: `Confirm your email, ${BRAND}` }

// Where the link in the email ends. The API already checked it and signed the person in.
export default async function Confirmed({ searchParams }: PageProps<'/confirmed'>) {
  const { error, next } = await searchParams
  const back = comeBack(next)?.path
  if (error === undefined) {
    const person = await findPerson()
    // Nobody is signed in by a link that was used before, or that a mail program opened first to check it.
    redirect(person && !isGuest(person) ? (back ?? '/') : withNext('/sign-in?confirmed', back))
  }
  return (
    <Door title="This link does not work">
      <p className={css.lead}>It is older than 24 hours, or a part of it is missing. Get a new one here.</p>
      <LinkForm kind="confirm" next={back} />
      <TestInbox />
      <div className={css.other}>
        <p>
          Confirmed already? <Link href={withNext('/sign-in', back)}>Sign in</Link>
        </p>
      </div>
    </Door>
  )
}
