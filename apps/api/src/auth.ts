import { betterAuth } from 'better-auth'
import { APIError } from 'better-auth/api'
import { env, pool } from './db.ts'

// Who tries a demo gets an account of their own with an address like this. ".invalid" is reserved, so no mail can ever arrive there.
export const GUESTS = '@demo.invalid'
export const isGuest = (email: string) => email.endsWith(GUESTS)

export const auth = betterAuth({
  database: pool,
  baseURL: env('BETTER_AUTH_URL'),
  secret: env('BETTER_AUTH_SECRET'),
  emailAndPassword: {
    enabled: true,
    // With auto sign-in on, signing up with a taken email returns an error that reveals the account exists.
    autoSignIn: false,
  },
  databaseHooks: {
    user: {
      create: {
        // Only our own code can make a guest (see start.ts), and that comes without a request.
        before: async ({ email }, ctx) => {
          if (ctx?.request && isGuest(email)) throw new APIError('BAD_REQUEST', { code: 'VALIDATION_ERROR', message: '[body.email] Invalid email address' })
        },
      },
    },
  },
  rateLimit: {
    enabled: true,
    // shortcut: counts live in this process's memory, move to shared storage when there are two API servers
    customRules: { '/sign-in/email': { window: 60, max: 10 } },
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
