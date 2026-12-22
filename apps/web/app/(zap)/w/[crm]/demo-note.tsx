import css from './demo-note.module.css'

// Who opens a demo gets an account with such an address (GUESTS in the API's auth.ts). The session has it, the type of getPerson does not say so.
export const isGuest = (person: object) => 'email' in person && String(person.email).endsWith('@demo.invalid')

// A new account starts empty, so this must not sound as if the demo is kept.
export const DemoNote = () => (
  <p className={css.note}>
    This demo is deleted after 24 hours. <a href="/sign-up">Make your own account</a>. It starts empty.
  </p>
)
