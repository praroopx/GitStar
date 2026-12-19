import { afterAll, beforeAll, test } from 'bun:test'
import assert from 'node:assert/strict'
import { getMigrations } from 'better-auth/db/migration'
import pg from 'pg'

// Runs in its own database, so your local data is never touched.
const name = `crm_test_${process.pid}`
const url = new URL(process.env.DATABASE_URL!)
const admin = new pg.Client({ connectionString: url.href })
await admin.connect()
await admin.query(`create database ${name}`)
url.pathname = name
process.env.DATABASE_URL = url.href

const { app } = await import('./app.ts')
const { auth, pool } = await import('./auth.ts')

beforeAll(async () => (await getMigrations(auth.options)).runMigrations())

afterAll(async () => {
  if (!pool.ended) await pool.end()
  await admin.query(`drop database ${name} with (force)`)
  await admin.end()
})

const origin = process.env.BETTER_AUTH_URL!
const riya = { name: 'Riya', email: 'riya@example.com', password: 'correct horse battery' }

// Each test uses its own ip, because sign-in is rate limited per ip.
const call = (path: string, { body, cookie = '', ip = '203.0.113.1', from = origin }: { body?: object; cookie?: string; ip?: string; from?: string } = {}) =>
  app.request(`/api/auth${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', origin: from, cookie, 'x-forwarded-for': ip },
    body: body && JSON.stringify(body),
  })

const whoAmI = async (cookie: string) => (await (await call('/get-session', { cookie })).json())?.user?.name
const cookieOf = (response: Response) => response.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')

test('sign up, sign in, who am I, sign out', async () => {
  const signUp = await call('/sign-up/email', { body: riya })
  assert.equal(signUp.status, 200)

  const signIn = await call('/sign-in/email', { body: riya })
  assert.equal(signIn.status, 200)
  assert.match(signIn.headers.get('set-cookie')!, /session_token=.*HttpOnly.*SameSite=Lax/i)

  const cookie = cookieOf(signIn)
  assert.equal(await whoAmI(cookie), 'Riya')
  assert.equal(await whoAmI(''), undefined)

  assert.equal((await call('/sign-out', { body: {}, cookie })).status, 200)
  assert.equal(await whoAmI(cookie), undefined, 'the old cookie must stop working')
})

test('the password is not stored as typed', async () => {
  const { rows } = await pool.query('select password from account')
  assert.equal(rows.length, 1)
  assert.ok(!rows[0].password.includes(riya.password))
})

test('errors do not reveal whether an email exists', async () => {
  const ip = '203.0.113.2'
  const attempt = async (path: string, body: object) => {
    const response = await call(path, { body, ip })
    return { status: response.status, body: await response.json() }
  }

  const wrongPassword = await attempt('/sign-in/email', { ...riya, password: 'wrong password' })
  const unknownEmail = await attempt('/sign-in/email', { email: 'nobody@example.com', password: 'wrong password' })
  assert.equal(wrongPassword.status, 401)
  assert.deepEqual(unknownEmail, wrongPassword)

  const taken = await attempt('/sign-up/email', { ...riya, password: 'another password' })
  const fresh = await attempt('/sign-up/email', { ...riya, email: 'new@example.com' })
  assert.equal(taken.status, 200)
  assert.equal(fresh.status, 200)
  assert.deepEqual(Object.keys(taken.body.user).sort(), Object.keys(fresh.body.user).sort())
  assert.equal(taken.body.token, fresh.body.token)

  assert.equal((await attempt('/sign-in/email', riya)).status, 200, 'the real password must survive a second sign-up')
})

test('sign-in is rate limited per visitor, even with a faked address', async () => {
  const body = { email: riya.email, password: 'wrong password' }
  const guess = async (ip: string) => (await call('/sign-in/email', { body, ip })).status

  for (let i = 0; i < 10; i++) assert.equal(await guess(`198.51.100.${i}, 203.0.113.3`), 401)
  assert.equal(await guess('198.51.100.99, 203.0.113.3'), 429)
  assert.equal(await guess('203.0.113.4'), 401, 'other visitors are not blocked')
})

test('requests from other websites are refused', async () => {
  const response = await call('/sign-in/email', { body: riya, ip: '203.0.113.5', cookie: 'a=b', from: 'https://evil.example' })
  assert.equal(response.status, 403)
})

// Last, because it closes the database connection.
test('health reports whether the database answers', async () => {
  assert.equal((await app.request('/health')).status, 200)
  await pool.end()
  assert.equal((await app.request('/health')).status, 503)
})
