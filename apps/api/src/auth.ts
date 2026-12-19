import { betterAuth } from 'better-auth'
import pg from 'pg'

const env = (name: string) => {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is missing. Copy apps/api/.env.example to apps/api/.env and fill it in.`)
  return value
}

export const pool = new pg.Pool({ connectionString: env('DATABASE_URL'), connectionTimeoutMillis: 5000 })
// Without this, losing an idle database connection would crash the API.
pool.on('error', (error) => console.error('Postgres connection lost:', error.message))

export const auth = betterAuth({
  database: pool,
  baseURL: env('BETTER_AUTH_URL'),
  secret: env('BETTER_AUTH_SECRET'),
  emailAndPassword: {
    enabled: true,
    // With auto sign-in on, signing up with a taken email returns an error that reveals the account exists.
    autoSignIn: false,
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
