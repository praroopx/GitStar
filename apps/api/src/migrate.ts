import { getMigrations } from 'better-auth/db/migration'
import { readdir } from 'node:fs/promises'
import { auth } from './auth.ts'
import { pool, transaction } from './db.ts'

// Sign-in tables first, then each file in migrations/ once, in name order. Returns what was applied.
export async function migrate(): Promise<string[]> {
  const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(auth.options)
  await runMigrations()
  const applied = [...toBeCreated, ...toBeAdded].map(({ table }) => table)

  await pool.query('create table if not exists migrations (name text primary key, applied_at timestamptz not null default now())')
  const { rows } = await pool.query<{ name: string }>('select name from migrations')
  const done = new Set(rows.map(({ name }) => name))
  const folder = `${import.meta.dir}/../migrations`
  for (const name of (await readdir(folder)).filter((file) => file.endsWith('.sql')).sort()) {
    if (done.has(name)) continue
    const sql = await Bun.file(`${folder}/${name}`).text()
    await transaction(async (db) => {
      await db.query(sql)
      await db.query('insert into migrations (name) values ($1)', [name])
    })
    applied.push(name)
  }
  return applied
}

if (import.meta.main) {
  console.log('Migrated:', (await migrate()).join(', ') || 'already up to date')
  await pool.end()
}
