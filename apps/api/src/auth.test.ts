import { afterEach, expect, setSystemTime, spyOn, test } from 'bun:test'
import assert from 'node:assert/strict'
import { linkIn, mailTo, person, post } from '../test/people.ts'
import { app } from './app.ts'
import { pool } from './db.ts'
import { MAILS_A_DAY } from './mail.ts'

const origin = process.env.BETTER_AUTH_URL!
const password = 'correct horse battery'
const riya = { name: 'Riya', email: 'riya@example.com', password }
afterEach(() => void post.mockClear())

// Everyone has their own address, because most things here are limited per address.
let visitors = 0
const newAddress = () => `203.0.113.${++visitors}`

const call = (path: string, { body, cookie = '', ip = newAddress(), from = origin }: { body?: object; cookie?: string; ip?: string; from?: string } = {}) =>
  app.request(`/api/auth${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', origin: from, cookie, 'x-forwarded-for': ip },
    body: body && JSON.stringify(body),
  })
const answer = async (path: string, body: object, cookie?: string) => {
  const response = await call(path, { body, cookie })
  return { status: response.status, body: await response.json() }
}

const whoAmI = async (cookie: string) => (await (await call('/get-session', { cookie })).json())?.user?.name
const cookieOf = (response: Response) => response.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
// What a browser does with a link in an email. The page it ends on is without our own origin.
const open = async (link: string) => {
  const response = await app.request(link, { headers: { 'x-forwarded-for': newAddress() } })
  return { status: response.status, to: response.headers.get('location')?.replace(origin, ''), cookie: cookieOf(response) }
}

// Someone who signed up, and has not opened the link yet.
const newcomer = async (more: object = {}) => {
  const account = { name: 'Asha', email: `${crypto.randomUUID()}@example.com`, password }
  expect((await call('/sign-up/email', { body: { ...account, ...more } })).status).toBe(200)
  return { ...account, mail: await mailTo(account.email) }
}
const signIn = async (body: object) => cookieOf(await call('/sign-in/email', { body }))
const member = async () => {
  const account = await newcomer()
  await open(linkIn(account.mail))
  return { ...account, cookie: await signIn(account) }
}

test('sign up, open the link in the email, sign in, who am I, sign out', async () => {
  assert.equal((await call('/sign-up/email', { body: riya })).status, 200)
  await open(linkIn(await mailTo(riya.email)))
  const signedIn = await call('/sign-in/email', { body: riya })
  assert.equal(signedIn.status, 200)
  assert.match(signedIn.headers.get('set-cookie')!, /session_token=.*HttpOnly.*SameSite=Lax/i)
  const cookie = cookieOf(signedIn)
  assert.equal(await whoAmI(cookie), 'Riya')
  assert.equal(await whoAmI(''), undefined)
  assert.equal((await call('/sign-out', { body: {}, cookie })).status, 200)
  assert.equal(await whoAmI(cookie), undefined, 'the old cookie must stop working')
})

test('someone who signed up with your address first gets nothing', async () => {
  const email = `${crypto.randomUUID()}@example.com`
  const theirs = { name: 'Not you', email, password: 'the password of a stranger' }
  await answer('/sign-up/email', theirs)
  await answer('/sign-up/email', { ...theirs, name: 'You', password })
  // The link must not sign you in, or you would work in an account that they can open too.
  expect(await open(linkIn(await mailTo(email)))).toEqual({ status: 302, to: '/confirmed', cookie: '' })
  expect((await answer('/sign-in/email', { email, password })).status).toBe(401)
  // So you set a password, and theirs is gone.
  await answer('/request-password-reset', { email })
  const token = /reset-password\/(\w+)/.exec(linkIn(await mailTo(email, 'new password')))![1]
  expect((await answer('/reset-password', { newPassword: password, token })).status).toBe(200)
  expect((await answer('/sign-in/email', theirs)).status).toBe(401)
  expect((await answer('/sign-in/email', { email, password })).status).toBe(200)
})

test('the link leads to where the person was going, and never to a page that a stranger chose', async () => {
  const invited = await newcomer({ callbackURL: '/confirmed?next=%2Fjoin%2Fabc' })
  expect(await open(linkIn(invited.mail))).toMatchObject({ status: 302, to: '/confirmed?next=%2Fjoin%2Fabc' })
  // Someone's own website is on our address too, so a page there could look like ours.
  const tricked = await newcomer({ callbackURL: '/s/evil?next=%2Fnew' })
  expect((await open(linkIn(tricked.mail))).to).toBe('/confirmed?next=%2Fnew')
  expect((await open(linkIn((await newcomer()).mail))).to).toBe('/confirmed')
  expect((await answer('/sign-up/email', { ...riya, email: 'b@example.com', callbackURL: 'https://evil.example/' })).status).toBe(403)
})

test('nobody can sign in before the link was opened, and hears why only with the right password', async () => {
  const asha = await newcomer()
  post.mockClear()
  expect((await answer('/sign-in/email', { ...asha, password: 'wrong password' })).status).toBe(401)
  expect(post).not.toHaveBeenCalled()
  const refused = await answer('/sign-in/email', { email: asha.email, password, callbackURL: '/confirmed?next=%2Fnew' })
  expect(refused).toMatchObject({ status: 403, body: { code: 'EMAIL_NOT_VERIFIED' } })
  // It comes with a new link.
  expect((await open(linkIn(await mailTo(asha.email)))).to).toBe('/confirmed?next=%2Fnew')
  expect((await answer('/sign-in/email', asha)).status).toBe(200)
})

test('a link can be opened twice, and a wrong or old one says so', async () => {
  const asha = await newcomer()
  const link = linkIn(asha.mail)
  await open(link)
  expect(await open(link)).toEqual({ status: 302, to: '/confirmed', cookie: '' })
  expect((await open(link.replace(/token=[^&]+/, 'token=nonsense'))).to).toBe('/confirmed?error=INVALID_TOKEN')
  const bala = await newcomer()
  setSystemTime(Date.now() + 25 * 60 * 60_000)
  const old = await open(linkIn(bala.mail))
  setSystemTime()
  expect(old).toMatchObject({ to: '/confirmed?error=TOKEN_EXPIRED', cookie: '' })
})

test('nobody can say themselves that their email is right', async () => {
  const asha = await newcomer({ emailVerified: true })
  expect((await answer('/sign-in/email', asha)).status).toBe(403)
  await open(linkIn(asha.mail))
  const cookie = await signIn(asha)
  await answer('/update-user', { emailVerified: false, name: 'Asha K' }, cookie)
  expect((await (await call('/get-session', { cookie })).json()).user).toMatchObject({ name: 'Asha K', emailVerified: true })
})

test('a new password: the link works once, and every other sign-in ends', async () => {
  const asha = await member()
  const ask = await answer('/request-password-reset', { email: asha.email, redirectTo: '/new-password?next=%2Fjoin%2Fabc' })
  expect(ask.status).toBe(200)
  const { to } = await open(linkIn(await mailTo(asha.email, 'password')))
  expect(to).toMatch(/^\/new-password\?next=%2Fjoin%2Fabc&token=\w+$/)
  const token = new URL(to!, origin).searchParams.get('token')
  const change = (newPassword: string) => answer('/reset-password', { newPassword, token })
  expect((await change('short')).status).toBe(400)
  expect((await change('a new password')).status).toBe(200)
  expect(await whoAmI(asha.cookie)).toBeUndefined()
  expect((await answer('/sign-in/email', asha)).status).toBe(401)
  expect((await answer('/sign-in/email', { ...asha, password: 'a new password' })).status).toBe(200)
  expect(await change('another password')).toMatchObject({ status: 400, body: { code: 'INVALID_TOKEN' } })
})

test('a link for a new password ends after an hour, and never leads to a page that a stranger chose', async () => {
  const asha = await member()
  await answer('/request-password-reset', { email: asha.email, redirectTo: '/s/evil' })
  const link = linkIn(await mailTo(asha.email, 'password'))
  expect((await open(link)).to).toMatch(/^\/new-password\?token=\w+$/)
  setSystemTime(Date.now() + 61 * 60_000)
  const late = await open(link)
  setSystemTime()
  expect(late.to).toBe('/new-password?error=INVALID_TOKEN')
})

test('the password is not stored as typed', async () => {
  const { rows } = await pool.query('select password from account a join "user" u on u.id = a."userId" where u.email = $1', [riya.email])
  assert.equal(rows.length, 1)
  assert.ok(!rows[0].password.includes(riya.password))
})

test('nothing reveals whether an email has an account', async () => {
  const nobody = () => `${crypto.randomUUID()}@example.com`
  const timed = async (path: string, body: object) => {
    const start = performance.now()
    const { status, body: said } = await answer(path, body)
    return { status, said, took: performance.now() - start }
  }
  const wrong = { password: 'wrong password' }
  const wrongPassword = await answer('/sign-in/email', { ...riya, ...wrong })
  expect(wrongPassword.status).toBe(401)
  expect(await answer('/sign-in/email', { email: nobody(), ...wrong })).toEqual(wrongPassword)

  // A mail server that never answers must not make a difference that someone can measure.
  post.mockImplementation(() => new Promise(() => {}))
  const waiting = await newcomer()
  const taken = await timed('/sign-up/email', { ...riya, ...wrong })
  const fresh = await timed('/sign-up/email', { ...riya, email: nobody() })
  const shape = ({ status, said }: typeof taken) => [status, Object.keys(said.user).sort(), said.token, said.user.emailVerified, said.user.name]
  expect(shape(taken)).toEqual(shape(fresh))
  const pairs = [[taken, fresh]]
  for (const path of ['/request-password-reset', '/send-verification-email']) {
    const known = await timed(path, { email: waiting.email })
    const unknown = await timed(path, { email: nobody() })
    expect([known.status, known.said]).toEqual([200, unknown.said])
    expect(await answer(path, { email: riya.email })).toEqual({ status: 200, body: unknown.said })
    pairs.push([known, unknown])
  }
  for (const [one, other] of pairs) expect(Math.abs(one!.took - other!.took)).toBeLessThan(150)
  post.mockImplementation(async () => {})
  expect((await answer('/sign-in/email', riya)).status).toBe(200) // the real password survived a second sign-up
})

test('who signs up again with the same address gets an email that says so, and the way in', async () => {
  const asha = await member()
  await answer('/sign-up/email', { name: 'Not Asha', email: asha.email.toUpperCase(), password: 'another password', callbackURL: '/confirmed?next=%2Fjoin%2Fabc' })
  const { text, html } = await mailTo(asha.email, 'already')
  for (const link of [`${origin}/sign-in?next=%2Fjoin%2Fabc`, `${origin}/forgot?next=%2Fjoin%2Fabc`]) {
    expect(text).toContain(link)
    expect(html).toContain(`href="${link}"`)
  }
  expect(text + html).not.toContain('Not Asha')
})

test('a new password also confirms the email, because the link was in it', async () => {
  const asha = await newcomer()
  await answer('/request-password-reset', { email: asha.email })
  const token = /reset-password\/(\w+)/.exec(linkIn(await mailTo(asha.email, 'new password')))![1]
  await answer('/reset-password', { newPassword: 'a new password', token })
  expect((await answer('/sign-in/email', { ...asha, password: 'a new password' })).status).toBe(200)
})

test('text that the database cannot keep is refused before it tells who has an account', async () => {
  const nobody = () => `${crypto.randomUUID()}@example.com`
  const odd: [string, object][] = [
    ['/sign-up/email', { name: 'a\0' }],
    ['/sign-up/email', { name: 'a', image: '\0' }],
    ['/sign-up/email', { name: 'a', callbackURL: '/confirmed?next=\ud800' }],
    ['/request-password-reset', { redirectTo: '/new-password?next=\ud800' }],
    ['/send-verification-email', { callbackURL: '/confirmed?next=\ud800' }],
  ]
  const waiting = await newcomer()
  for (const [path, body] of odd) {
    for (const email of [riya.email, waiting.email, nobody()]) expect((await answer(path, { password, ...body, email })).status).toBe(400)
  }
  // Every other letter is fine, such as one made of two halves.
  await newcomer({ name: 'आशा 👋' })
})

const mailsTo = (email: string) => post.mock.calls.filter(([one]) => one.to === email).length

test('one mailbox gets at most 3 emails of a kind in an hour, and one kind never uses up another', async () => {
  const asha = await newcomer()
  for (let i = 0; i < 4; i++) expect((await answer('/send-verification-email', { email: asha.email.toUpperCase() })).status).toBe(200)
  // Another mailbox is not blocked, and once its email is there, all others had their time.
  await newcomer()
  expect(mailsTo(asha.email)).toBe(3)
  await answer('/request-password-reset', { email: asha.email })
  await mailTo(asha.email, 'new password')
})

test('a plus address is the same mailbox', async () => {
  const name = crypto.randomUUID()
  const addresses = Array.from({ length: 5 }, (_, i) => `${name}+${i}@example.com`)
  for (const email of addresses) await answer('/sign-up/email', { ...riya, email })
  await newcomer()
  expect(addresses.map(mailsTo)).toEqual([1, 1, 1, 0, 0])
})

test('one visitor can not use up the emails of everyone', async () => {
  const ip = newAddress()
  const emails: string[] = []
  for (let hour = 1; hour <= 8; hour++) {
    setSystemTime(Date.now() + 60 * 60_000)
    for (let i = 0; i < 10; i++) emails.push(`${crypto.randomUUID()}@example.com`)
    const answers = await Promise.all(emails.slice(-10).map((email) => call('/sign-up/email', { ip, body: { ...riya, email } })))
    for (const { status } of answers) expect(status).toBe(200)
  }
  await newcomer()
  setSystemTime()
  expect(emails.map(mailsTo).reduce((a, b) => a + b)).toBe(60)
}, 20_000) // 80 passwords to scramble, which a small computer does slowly

test('when the emails of today are used up, it looks the same outside, and the log says it without an address', async () => {
  const most = MAILS_A_DAY.account
  const log = spyOn(console, 'error').mockImplementation(() => {})
  const email = `${crypto.randomUUID()}@example.com`
  MAILS_A_DAY.account = 0
  expect((await answer('/sign-up/email', { ...riya, email })).status).toBe(200)
  while (!log.mock.calls.length) await Bun.sleep(5)
  MAILS_A_DAY.account = most
  const said = log.mock.calls.flat().join(' ')
  log.mockRestore()
  expect(said).toContain('limit')
  expect(said).not.toContain(email)
  expect(post).not.toHaveBeenCalled()
})

test('an email that cannot be sent is in the log without the address', async () => {
  const log = spyOn(console, 'error').mockImplementation(() => {})
  const email = `${crypto.randomUUID()}@example.com`
  post.mockImplementation(async () => Promise.reject(Object.assign(new Error(`550 <${email}> is unknown`), { code: 'EENVELOPE' })))
  expect((await answer('/sign-up/email', { ...riya, email })).status).toBe(200)
  while (!log.mock.calls.length) await Bun.sleep(5)
  post.mockImplementation(async () => {})
  const said = log.mock.calls.flat().join(' ')
  log.mockRestore()
  expect(said).toContain('EENVELOPE')
  expect(said).not.toContain(email)
})

test('sign-in is rate limited per visitor, even with a faked address', async () => {
  const body = { email: riya.email, password: 'wrong password' }
  const guess = async (ip: string) => (await call('/sign-in/email', { body, ip })).status
  const ip = newAddress()
  for (let i = 0; i < 10; i++) assert.equal(await guess(`198.51.100.${i}, ${ip}`), 401)
  assert.equal(await guess(`198.51.100.99, ${ip}`), 429)
  assert.equal(await guess(newAddress()), 401, 'other visitors are not blocked')
})

test('one visitor can make 10 accounts and ask for 5 links of a kind in ten minutes', async () => {
  const limits = [['/sign-up/email', 10], ['/request-password-reset', 5], ['/send-verification-email', 5]] as const
  for (const [path, most] of limits) {
    const ip = newAddress()
    const ask = async () => (await call(path, { ip, body: { ...riya, email: `${crypto.randomUUID()}@example.com` } })).status
    const all = await Promise.all(Array.from({ length: most + 1 }, ask))
    expect(all.sort()).toEqual([...Array(most).fill(200), 429])
  }
})

test('requests from other websites are refused', async () => {
  const response = await call('/sign-in/email', { body: riya, cookie: 'a=b', from: 'https://evil.example' })
  assert.equal(response.status, 403)
})

test('asking who is signed in has no limit, because the web app asks it for every page of every visitor', async () => {
  const { cookie, name } = await person()
  const answers = await Promise.all(Array.from({ length: 150 }, () => app.request('/api/auth/get-session', { headers: { cookie } })))
  expect(new Set(answers.map((r) => r.status))).toEqual(new Set([200]))
  expect(((await answers.at(-1)!.json()) as { user: { name: string } }).user.name).toBe(name)
})
