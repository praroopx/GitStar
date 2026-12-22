import Link from 'next/link'
import type { ReactNode } from 'react'
import { AuthForm } from './auth-form'
import css from './auth.module.css'
import { comeBack, withNext } from './come-back'
import { DemoButton } from './demo-button'
import { Gate, Shop } from './frame'
import { get } from './server'

type Props = { action: 'sign-in' | 'sign-up'; next: unknown; said?: string }

const copy = {
  'sign-in': { title: 'Sign in', ask: 'New here?', other: 'Create an account', otherPath: '/sign-up' },
  'sign-up': { title: 'Create your account', ask: 'Already have an account?', other: 'Sign in', otherPath: '/sign-in' },
} as const

export function AuthPage({ action, next, said }: Props) {
  const back = comeBack(next)
  const { title, ask, other, otherPath } = copy[action]
  const why =
    back?.about !== undefined
      ? `${title} to ${back.about ? 'keep your description' : 'describe your business'}`
      : back
        ? `${title} to ${back.path.startsWith('/build/') ? 'see your build' : 'open your invite'}`
        : title
  return (
    <Door title={why}>
      {said && <p role="status">{said}</p>}
      {back?.about && (
        <figure className={css.wrote}>
          <figcaption>You wrote</figcaption>
          <blockquote>“{back.about}”</blockquote>
        </figure>
      )}
      <AuthForm action={action} next={back?.path} />
      <div className={css.other}>
        <p>
          {ask} <Link href={withNext(otherPath, back?.path)}>{other}</Link>
        </p>
        {action === 'sign-up' && (
          <p>
            <Link href="/privacy">What we keep about you</Link>
          </p>
        )}
        {/* Not for someone on the way to an invite or their own text. */}
        {!back && <DemoButton className={css.demo}>Look around a demo first</DemoButton>}
      </div>
    </Door>
  )
}

// A page about getting in: the sign says what, the door has the form, and the shop waits beside it.
export const Door = ({ title, children }: { title: string; children: ReactNode }) => (
  <Shop title={title}>
    <div className={css.front}>
      <div className={css.door}>{children}</div>
      <Window />
    </div>
  </Shop>
)

// While no mail service is set up, emails reach nobody, so it says where they are.
export async function TestInbox() {
  // Only a note, so without an answer the page goes on without it.
  const { testInbox } = (await get<{ testInbox: string | null }>('test-inbox').catch(() => undefined)) ?? {}
  if (!testInbox) return null
  return (
    <p className={css.note}>
      No mail service is set up yet, so emails reach nobody. You can read them in the <a href={testInbox}>test inbox</a>.
    </p>
  )
}

// The same made-up coaching class as on the first page.
const board = [
  { stage: 'New Lead', leads: [['Ishaan Kulkarni', 'Class 9, Maths', '₹2,500'], ['Ananya Iyer', 'Class 10, Both', '₹4,500']] },
  { stage: 'Demo Completed', leads: [['Rohit Kumar', 'Class 8, Maths', '₹2,500']] },
  { stage: 'Follow Up', leads: [['Sneha Patel', 'Class 9, Science', '₹2,500'], ['Zoya Khan', 'Class 8, Both', '₹4,500']] },
  { stage: 'Enrolled', leads: [['Omkar Bhosale', 'Class 10, Maths', '₹2,500']] },
]

// What is waiting behind the counter. The shutter hangs over the top of it until someone signs in.
function Window() {
  return (
    <Gate className={css.window}>
      <figure>
        <p className={css.name} aria-hidden="true">
          Monthly Students
        </p>
        <div className={css.board}>
          {board.map(({ stage, leads }) => (
            <section key={stage}>
              <h2>
                {stage} <span>{leads.length}</span>
              </h2>
              <ul role="list">
                {leads.map(([name, about, fee]) => (
                  <li key={name}>
                    <strong>{name}</strong>
                    <span>{about}</span>
                    <span>
                      Monthly Fee <b>{fee}</b>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <figcaption>An example: the leads of a coaching class, and who to call next.</figcaption>
      </figure>
    </Gate>
  )
}
