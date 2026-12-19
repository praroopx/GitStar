import pg from 'pg'

export const env = (name: string) => {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is missing. Copy apps/api/.env.example to apps/api/.env and fill it in.`)
  return value
}

export const pool = new pg.Pool({ connectionString: env('DATABASE_URL'), connectionTimeoutMillis: 5000 })
// Without this, losing an idle database connection would crash the API.
pool.on('error', (error) => console.error('Postgres connection lost:', error.message))

// Runs everything in `work`, or nothing if it throws.
export async function transaction<T>(work: (db: pg.PoolClient) => Promise<T>): Promise<T> {
  const db = await pool.connect()
  let broken: Error | undefined
  try {
    await db.query('begin')
    const result = await work(db)
    await db.query('commit')
    return result
  } catch (error) {
    await db.query('rollback').catch((e) => (broken = e))
    throw error
  } finally {
    db.release(broken)
  }
}
