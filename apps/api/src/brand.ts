import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'
import { name } from './blueprint.ts'
import { pool } from './db.ts'
import { inWorkspace, isId, Refused, type SignedIn } from './workspace.ts'

// SQL for the address of a CRM's logo, or null. `crm` is the column that holds the id of the CRM.
export const logoOf = (crm: string) => `(select '/api/logo/' || logos.id from logos where logos.workspace_id = ${crm}) as logo`

// Sign-in is already checked by the routes in crm.ts, which share the same address.
export const brand = new Hono<SignedIn>()

brand.patch('/:crm', async (c) => {
  const id = c.req.param('crm')
  const body = z.object({ name }).safeParse(await c.req.json().catch(() => null))
  return inWorkspace(c.get('userId'), id, 'owner', async (db) => {
    if (!body.success) return c.json({ message: 'Enter a name of 1 to 60 characters.' }, 400)
    await db.query('update workspaces set name = $2 where id = $1', [id, body.data.name])
    return c.body(null, 204)
  })
})

const small = bodyLimit({ maxSize: 300 * 1024, onError: (c) => c.json({ message: 'This picture is too big. Use one of at most 300 KB.' }, 413) })

brand.put('/:crm/logo', small, async (c) => {
  const id = c.req.param('crm')
  const data = Buffer.from(await c.req.arrayBuffer())
  const type = typeOf(data)
  return inWorkspace(c.get('userId'), id, 'owner', async (db) => {
    if (!type) return c.json({ message: 'Use a PNG, JPEG or WebP picture.' }, 400)
    const { rows } = await db.query<{ logo: string }>(
      `insert into logos (workspace_id, type, data) values ($1, $2, $3)
       on conflict (workspace_id) do update set id = excluded.id, type = excluded.type, data = excluded.data returning '/api/logo/' || id as logo`,
      [id, type, data],
    )
    return c.json(rows[0]!)
  })
})

brand.delete('/:crm/logo', async (c) => {
  const id = c.req.param('crm')
  await inWorkspace(c.get('userId'), id, 'owner', (db) => db.query('delete from logos where workspace_id = $1', [id]))
  return c.body(null, 204)
})

// Never from what the sender says it is. An SVG can hold a script, so it is not one of these.
function typeOf(data: Buffer): string | undefined {
  const text = data.toString('latin1', 0, 12)
  if (text.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png'
  if (text.startsWith('\xff\xd8\xff')) return 'image/jpeg'
  if (/^RIFF[^]{4}WEBP$/.test(text)) return 'image/webp'
}

// For everyone, because websites and invites show it. Nobody can guess the id.
export const logo = new Hono()

logo.get('/:id', async (c) => {
  const id = c.req.param('id')
  const { rows } = isId(id) ? await pool.query<{ type: string; data: Buffer<ArrayBuffer> }>('select type, data from logos where id = $1', [id]) : { rows: [] }
  if (!rows[0]) throw new Refused(404, 'This picture was not found.')
  return c.body(rows[0].data, 200, {
    'content-type': rows[0].type,
    'x-content-type-options': 'nosniff',
    'content-security-policy': `default-src 'none'`,
    'cache-control': 'public, max-age=31536000, immutable',
  })
})
