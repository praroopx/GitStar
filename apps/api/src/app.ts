import { Hono } from 'hono'
import { auth } from './auth.ts'
import { automations } from './automations.ts'
import { brand, logo } from './brand.ts'
import { builds } from './builds.ts'
import { changes } from './changes.ts'
import { crm } from './crm.ts'
import { pool } from './db.ts'
import { reports } from './reports.ts'
import { ownSite, publicSite } from './sites.ts'
import { start } from './start.ts'
import { join, team } from './team.ts'
import { Refused } from './workspace.ts'

export const app = new Hono()

app.get('/health', async (c) => {
  try {
    await pool.query('select 1')
    return c.json({ ok: true })
  } catch (error) {
    console.error('Health check failed:', error)
    return c.json({ ok: false }, 503)
  }
})

// sign-up/email, sign-in/email, sign-out and get-session ("who am I")
app.all('/api/auth/*', (c) => auth.handler(c.req.raw))

app.route('/api/crm', crm)
app.route('/api/crm', team)
app.route('/api/crm', ownSite)
app.route('/api/crm', automations)
app.route('/api/crm', changes)
app.route('/api/crm', brand)
app.route('/api', start)
app.route('/api/join', join)
app.route('/api/builds', builds)
app.route('/api/site', publicSite)
app.route('/api/logo', logo)
app.route('/api/report', reports)

app.onError((error, c) => {
  if (error instanceof Refused) return c.json({ message: error.message }, error.status)
  console.error(error)
  return c.json({ message: 'Something went wrong. Please try again.' }, 500)
})
