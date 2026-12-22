import { expect, test } from 'bun:test'
import { pool, transaction } from './db.ts'
import { migrate } from './migrate.ts'

test('running migrations again changes nothing', async () => {
  expect(await migrate()).toEqual([])
  const { rows } = await pool.query(
    `select table_name from information_schema.tables
     where table_name in ('workspaces', 'blueprints', 'records', 'ai_requests', 'members', 'invites', 'invite_emails', 'builds', 'sites')`,
  )
  expect(rows).toHaveLength(9)
})

test('CRMs made before teams existed keep their owner and records', async () => {
  const read = (name: string) => Bun.file(`${import.meta.dir}/../migrations/${name}`).text()
  const upgrade = transaction(async (db) => {
    // The old tables, next to the real ones, in a schema that is thrown away again.
    await db.query('create schema before_teams')
    await db.query('create table before_teams."user" (id text primary key, name text, email text)')
    await db.query('set local search_path to before_teams')
    await db.query(await read('001_crm.sql'))
    await db.query(`insert into "user" (id) values ('a'), ('b'), ('nobody')`)
    await db.query(`insert into workspaces (owner_id, name) values ('a', 'One'), ('b', 'Two')`)
    await db.query(`insert into records (workspace_id, object_id, data) select id, gen_random_uuid(), '{}' from workspaces, generate_series(1, 3)`)
    await db.query(await read('002_teams.sql'))
    const { rows } = await db.query(
      `select m.user_id, m.role, w.name, count(*)::int as records
       from workspaces w join members m on m.workspace_id = w.id join records r on r.workspace_id = w.id group by 1, 2, 3 order by 1`,
    )
    throw { rows }
  })
  expect(await upgrade.catch((thrown) => thrown.rows ?? thrown)).toEqual([
    { user_id: 'a', role: 'owner', name: 'One', records: 3 },
    { user_id: 'b', role: 'owner', name: 'Two', records: 3 },
  ])
})

test('everyone who had an account before emails were checked can still sign in', async () => {
  const sql = await Bun.file(`${import.meta.dir}/../migrations/011_verified_emails.sql`).text()
  const upgrade = transaction(async (db) => {
    await db.query('create schema before_links')
    await db.query('set local search_path to before_links')
    await db.query('create table "user" (id int, "emailVerified" boolean not null)')
    await db.query('insert into "user" values (1, false), (2, true)')
    await db.query(sql)
    throw { rows: (await db.query('select "emailVerified" from "user"')).rows }
  })
  expect(await upgrade.catch((thrown) => thrown.rows ?? thrown)).toEqual([{ emailVerified: true }, { emailVerified: true }])
})
