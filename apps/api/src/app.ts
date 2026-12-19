import { Hono } from 'hono'
import { auth } from './auth.ts'
import { crm } from './crm.ts'
import { pool } from './db.ts'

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

app.onError((error, c) => {
  console.error(error)
  return c.json({ message: 'Something went wrong. Please try again.' }, 500)
})
