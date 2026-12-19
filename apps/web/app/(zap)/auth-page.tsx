import Link from 'next/link'
import { AuthForm } from './auth-form'
import css from './auth.module.css'
import { comeBack } from './come-back'
import { Frame } from './frame'
import { kindClass } from './kinds'

type Props = { action: 'sign-in' | 'sign-up'; next: unknown; signedUp?: boolean }

const copy = {
  'sign-in': { title: 'Sign in', ask: 'New here?', other: 'Create an account', otherPath: '/sign-up' },
  'sign-up': { title: 'Create your account', ask: 'Already have an account?', other: 'Sign in', otherPath: '/sign-in' },
}

// Real words from apps/api/test/coaching.json, and the lists the agent made from them.
// y is where the words start and end, in sixteenths of an em, so the band meets them exactly. Same numbers in the CSS.
const example = [
  { words: 'regular monthly students,', y: [40, 84], list: 'Monthly Students', stages: 10 },
  { words: 'crash course students,', y: [88, 132], list: 'Crash Course Students', stages: 10 },
  { words: 'and schools that want our teachers to take weekend workshops.', y: [136, 204], list: 'School Workshop Leads', stages: 9 },
]
// The lists are 80 high and 4 apart.
const band = ([top, bottom]: number[], i: number) => {
  const list = i * 84
  return `M0 ${top}C50 ${top} 50 ${list} 100 ${list}V${list + 80}C50 ${list + 80} 50 ${bottom} 0 ${bottom}Z`
}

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
    <Frame>
      <div className={css.split}>
        <div className={css.panel}>
          <div className={css.inner}>
            <h1>{why}</h1>
            {/* Says the same for a taken email, so it doesn't reveal who has an account. */}
            {signedUp && <p role="status">If that email was new, your account is ready. Sign in to continue.</p>}
            {back?.about && (
              <figure className={css.wrote}>
                <figcaption>You wrote</figcaption>
                <blockquote>“{back.about}”</blockquote>
              </figure>
            )}
            <AuthForm
              action={action}
              button={action === 'sign-in' ? 'Sign in' : 'Create account'}
              next={action === 'sign-in' ? (back?.path ?? '/') : `/sign-in?new&${query}`}
            />
            <p className={css.other}>
              {ask} <Link href={query ? `${otherPath}?${query}` : otherPath}>{other}</Link>
            </p>
          </div>
        </div>
        <Example />
      </div>
    </Frame>
  )
}

function Example() {
  return (
    <aside className={css.example} aria-label="An example">
      <div className={css.sheet}>
        <h2>A coaching class owner wrote</h2>
        <p>We get three types of leads:</p>
        {example.map(({ words }, i) => (
          <p key={words} className={`${css.words} ${kindClass(i)}`}>
            {words}
          </p>
        ))}
      </div>
      <svg viewBox="0 0 100 248" preserveAspectRatio="none" aria-hidden="true">
        {example.map(({ words, y }, i) => (
          <path key={words} className={kindClass(i)} d={band(y, i)} />
        ))}
      </svg>
      <div className={css.lists}>
        <h2>The lists it became</h2>
        {example.map(({ list, stages }, i) => (
          <div key={list} className={`${css.list} ${kindClass(i)}`}>
            <strong>{list}</strong>
            <span>{stages} stages</span>
          </div>
        ))}
      </div>
    </aside>
  )
}
