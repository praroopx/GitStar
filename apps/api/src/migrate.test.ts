import { expect, test } from 'bun:test'
import { pool } from './db.ts'
import { migrate } from './migrate.ts'

test('running migrations again changes nothing', async () => {
  expect(await migrate()).toEqual([])
  const { rows } = await pool.query(
    `select table_name from information_schema.tables
     where table_name in ('workspaces', 'blueprints', 'records', 'ai_requests', 'members', 'invites', 'builds', 'sites')`,
  )
  expect(rows).toHaveLength(8)
})
