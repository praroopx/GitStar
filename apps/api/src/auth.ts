import { betterAuth } from 'better-auth'
import { APIError } from 'better-auth/api'
import { env, pool } from './db.ts'
import { atMost } from './limit.ts'
import { letter, type Mail, mayMail, sendMail } from './mail.ts'

// Who tries a demo gets an account of their own with an address like this. ".invalid" is reserved, so no mail can ever arrive there.
export const GUESTS = '@demo.invalid'
export const isGuest = (email: string) => email.endsWith(GUESTS)

const HOUR = 60 * 60
// Anyone can type a stranger's address into these forms, so nobody's inbox gets flooded.
const mailboxMayGet = atMost(3, HOUR * 1000)

// Nobody waits for this, or the time an answer takes would tell who has an account. Problems are only in the log, without the address.
async function mailAccount(mail: Mail) {
  if (isGuest(mail.to) || !mailboxMayGet(mail.to)) return
  try {
    if (await mayMail('account', 1)) await sendMail(mail)
    else console.error('An account email was not sent: the limit for today is used up (MAILS_A_DAY in mail.ts).')
  } catch (error) {
    // The message of a mail server often has the address in it.
    console.error('An account email could not be sent:', (error as { code?: string }).code ?? 'unknown reason')
  }
}

// One of our own pages, which knows from `next` where the person was going, and checks it (come-back.ts in the web app).
// Whoever asked for the email chose `asked`, and that can be a stranger, so only its `next` is used.
function pageOf(page: string, asked: string | null | undefined): string {
  const next = URL.parse(asked ?? '', env('BETTER_AUTH_URL'))?.searchParams.get('next')
  const url = new URL(page, env('BETTER_AUTH_URL'))
  if (next && next.length < 5000) url.searchParams.set('next', next)
  return url.href
}

function linkTo(page: string, url: string): string {
  const link = new URL(url)
  link.searchParams.set('callbackURL', pageOf(page, link.searchParams.get('callbackURL')))
  return link.href
}

export const auth = betterAuth({
  database: pool,
  baseURL: env('BETTER_AUTH_URL'),
  secret: env('BETTER_AUTH_SECRET'),
  emailAndPassword: {
    enabled: true,
    // With auto sign-in on, signing up with a taken email returns an error that reveals the account exists.
    autoSignIn: false,
    requireEmailVerification: true,
    // Its owner may be waiting for an email, so they get one. The form itself says the same as for a new address.
    onExistingUserSignUp: async ({ user }, request) => {
      const asked = (await request?.json())?.callbackURL
      void mailAccount(
        letter({
          to: user.email,
          subject: 'You already have an account',
          about: 'Someone tried to make a Zapfront account with this email address, but there already is one. If that was you, sign in.',
          button: { words: 'Sign in', href: pageOf('/sign-in', asked) },
          other: { words: 'Forgot your password? Set a new one', href: pageOf('/forgot', asked) },
          small: 'If it wasn’t you, ignore this email. Nothing has changed.',
        }),
      )
    },
    resetPasswordTokenExpiresIn: HOUR,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) =>
      void mailAccount(
        letter({
          to: user.email,
          subject: 'Set a new password',
          about: 'You asked for a new password for your Zapfront account.',
          button: { words: 'Choose a new password', href: linkTo('/new-password', url) },
          small: 'The link works once, for 1 hour. If you didn’t ask for this, ignore this email. Your password stays the same.',
        }),
      ),
  },
  emailVerification: {
    expiresIn: 24 * HOUR,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    // No name in it: whoever signed up typed that, and it need not be the owner of this address.
    sendVerificationEmail: async ({ user, url }) =>
      void mailAccount(
        letter({
          to: user.email,
          subject: 'Confirm your email',
          about: 'Open this link and your Zapfront account is ready. It signs you in.',
          button: { words: 'Confirm my email', href: linkTo('/confirmed', url) },
          small: 'The link works for 24 hours. If you didn’t sign up, don’t open it, and nothing happens.',
        }),
      ),
  },
  databaseHooks: {
    user: {
      create: {
        // Only our own code can make a guest (see start.ts), and that comes without a request. No mail reaches a guest, so they need no link.
        before: async ({ email }, ctx) => {
          if (!isGuest(email)) return
          if (!ctx?.request) return { data: { emailVerified: true } }
          throw new APIError('BAD_REQUEST', { code: 'VALIDATION_ERROR', message: '[body.email] Invalid email address' })
        },
      },
    },
  },
  rateLimit: {
    enabled: true,
    // shortcut: counts live in this process's memory, move to shared storage when there are two API servers
    customRules: {
      // The web app asks this for every page, so all visitors would share one limit. The cookie can't be guessed.
      '/get-session': false,
      '/sign-in/email': { window: 60, max: 10 },
      '/sign-up/email': { window: 600, max: 10 },
      '/request-password-reset': { window: 600, max: 5 },
      '/send-verification-email': { window: 600, max: 5 },
    },
  },
  advanced: {
    // Better Auth skips this check in test mode (which `bun test` sets), so keep it on everywhere.
    disableOriginCheck: false,
    // Sign-in is limited per visitor address: the last one in x-forwarded-for that isn't this machine.
    // shortcut: Next.js passes that header on unchecked and doesn't add it, so visitors share one limit and can
    // fake their way past it. Put a load balancer or nginx that adds it in front before this goes on the internet.
    ipAddress: { trustedProxies: ['127.0.0.1', '::1'] },
  },
})
