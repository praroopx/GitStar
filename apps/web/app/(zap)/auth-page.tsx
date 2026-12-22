import Link from 'next/link'
import { AuthForm } from './auth-form'
import css from './auth.module.css'
import { comeBack } from './come-back'
import { DemoButton } from './demo-button'
import { Gate, Shop } from './frame'

type Props = { action: 'sign-in' | 'sign-up'; next: unknown; signedUp?: boolean }

const copy = {
  'sign-in': { title: 'Sign in', ask: 'New here?', other: 'Create an account', otherPath: '/sign-up' },
  'sign-up': { title: 'Create your account', ask: 'Already have an account?', other: 'Sign in', otherPath: '/sign-in' },
} as const

export function AuthPage({ action, next, signedUp }: Props) {
  const back = comeBack(next)
  const query = back ? `next=${encodeURIComponent(back.path)}` : ''
  const { title, ask, other, otherPath } = copy[action]
  const why =
    back?.about !== undefined
      ? `${title} to ${back.about ? 'keep your description' : 'describe your business'}`
      : back
        ? `${title} to ${back.path.startsWith('/build/') ? 'see your build' : 'open your invite'}`
        : title
  return (
    <Shop title={why}>
      <div className={css.front}>
        <div className={css.door}>
          {/* Says the same for a taken email, so it doesn't reveal who has an account. */}
          {signedUp && <p role="status">If that email was new, your account is ready. Sign in to continue.</p>}
          {back?.about && (
            <figure className={css.wrote}>
              <figcaption>You wrote</figcaption>
              <blockquote>“{back.about}”</blockquote>
            </figure>
          )}
          <AuthForm action={action} next={action === 'sign-in' ? (back?.path ?? '/') : `/sign-in?new&${query}`} />
          <div className={css.other}>
            <p>
              {ask} <Link href={query ? `${otherPath}?${query}` : otherPath}>{other}</Link>
            </p>
            {action === 'sign-up' && <p><Link href="/privacy">What we keep about you</Link></p>}
            {/* Not for someone on the way to an invite or their own text. */}
            {!back && <DemoButton className={css.demo}>Look around a demo first</DemoButton>}
          </div>
        </div>
        <Window />
      </div>
    </Shop>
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
