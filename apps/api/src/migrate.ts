import { getMigrations } from 'better-auth/db/migration'
import { auth, pool } from './auth.ts'

const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(auth.options)
await runMigrations()
await pool.end()
console.log('Migrated:', [...toBeCreated, ...toBeAdded].map(({ table }) => table).join(', ') || 'already up to date')
