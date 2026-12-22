import { beforeEach, expect, test } from 'bun:test'
import { app } from './app.ts'
import { pool } from './db.ts'
import { mayMail } from './mail.ts'

beforeEach(async () => void (await pool.query('delete from mail_use')))

test('the whole site sends 300 invites a day, also when many people ask at once', async () => {
  const answers = await Promise.all(Array.from({ length: 20 }, () => mayMail('invite', 20)))
  expect(answers.filter(Boolean)).toHaveLength(15)
  expect(await mayMail('invite', 1)).toBe(false)
  expect(await mayMail('account', 1)).toBe(true)
})

test('what does not fit is not counted, and tomorrow starts at zero', async () => {
  expect(await mayMail('invite', 290)).toBe(true)
  expect(await mayMail('invite', 11)).toBe(false)
  expect(await mayMail('invite', 10)).toBe(true)
  await pool.query('update mail_use set day = day - 1')
  expect(await mayMail('invite', 20)).toBe(true)
})

test('without a mail service, the website can say where the emails are', async () => {
  expect(await (await app.request('/api/test-inbox')).json()).toEqual({ testInbox: process.env.SMTP_URL ? null : 'http://localhost:8452' })
})
