import { afterAll } from 'bun:test'
import pg from 'pg'

// All test files share one temporary database, so your local data is never touched.
const name = `crm_test_${process.pid}`
const url = new URL(process.env.DATABASE_URL!)
const admin = new pg.Client({ connectionString: url.href })
await admin.connect()
await admin.query(`create database ${name}`)
url.pathname = name
process.env.DATABASE_URL = url.href
process.env.KAFKA_TOPIC = name

const { migrate } = await import('../src/migrate.ts')
const { pool } = await import('../src/db.ts')
const { MAILS_A_DAY } = await import('../src/mail.ts')
// The tests make more people in a day than a new website gets.
MAILS_A_DAY.account = MAILS_A_DAY.reset = 100_000
await migrate()

afterAll(async () => {
  await pool.end()
  await admin.query(`drop database ${name} with (force)`)
  await admin.end()
})
