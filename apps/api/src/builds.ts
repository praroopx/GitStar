import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'
import { AiError } from './ai.ts'
import type { Draft } from './blueprint.ts'
import { build, type Step } from './build.ts'
import { giveTurnBack, takeTurn } from './crm.ts'
import { pool, transaction } from './db.ts'
import type { DraftSite } from './site.ts'
import { isId, Refused, type SignedIn, signedIn } from './workspace.ts'

type Result = { draft: Draft; site: DraftSite; leftOver: string[] }
export type Build = { id: string; status: 'working' | 'done' | 'failed'; steps: Step[]; createdAt: string; description: string; message?: string } & Partial<Result>

// shortcut: builds run inside this process, move them to a job queue when there are two API servers
const running = new Set<string>()

export const builds = new Hono<SignedIn>()

builds.use(signedIn)
builds.use(bodyLimit({ maxSize: 64 * 1024, onError: (c) => c.json({ message: 'That is too much at once.' }, 413) }))
// Not done when the API starts, because then a database that is away at that moment, or when a build ends,
// would leave a build on "working" forever. Nobody can see one before this has run.
builds.use(async (_, next) => {
  await failInterrupted()
  await next()
})

async function failInterrupted() {
  const { rows } = await pool.query<{ id: string }>(`select id from builds where status = 'working'`)
  const lost = rows.map(({ id }) => id).filter((id) => !running.has(id))
  if (!lost.length) return
  await pool.query(`update builds set status = 'failed', message = $2 where id = any($1) and status = 'working'`, [
    lost,
    'The work was interrupted before it was finished. Please try again.',
  ])
}

const Description = z
  .string()
  .transform((text) => text.toWellFormed().replaceAll('\0', '').trim())
  .pipe(z.string().min(20).max(10_000))

builds.post('/', async (c) => {
  const body = z.object({ description: Description }).safeParse(await c.req.json().catch(() => null))
  if (!body.success) return c.json({ message: 'Describe your business in 20 to 10,000 characters.' }, 400)

  const { description } = body.data
  const userId = c.get('userId')
  const id = crypto.randomUUID()
  running.add(id) // before it is saved, or it could look interrupted
  let design: string | undefined
  try {
    const refused = await transaction(async (db) => {
      const turn = await takeTurn(db, userId, 'design')
      const { rows } = await db.query<{ id: string }>(`select id from builds where user_id = $1 and status = 'working'`, [userId])
      if (rows[0]) {
        if ('id' in turn) await giveTurnBack(turn.id, db)
        return c.json({ id: rows[0].id, message: 'You already have a build running. Please wait until it is finished.' }, 409)
      }
      if ('none' in turn) return c.json({ message: turn.none }, 429)
      design = turn.id
      await db.query('insert into builds (id, user_id, description) values ($1, $2, $3)', [id, userId, description])
    })
    if (refused) {
      running.delete(id)
      return refused
    }
  } catch (error) {
    running.delete(id)
    throw error
  }
  // Not awaited: the answer goes out now and the work continues.
  run(id, description, design!)
    .catch(log)
    .finally(() => running.delete(id))
  return c.json({ id }, 202)
})

async function run(id: string, description: string, design: string) {
  let saving = Promise.resolve()
  // One after the other, so they stay in order. A step that can't be saved is no reason to stop the work.
  const onStep = (step: Step) =>
    (saving = saving.then(async () => void (await pool.query('update builds set steps = steps || $2::jsonb where id = $1', [id, JSON.stringify([step])]))).catch(log))
  try {
    const result: Result = await build(description, onStep)
    await saving
    await pool.query(`update builds set status = 'done', result = $2 where id = $1`, [id, result])
  } catch (error) {
    const reason = error instanceof AiError ? error.reason : 'other'
    if (reason === 'other') log(error)
    if (reason === 'busy') await giveTurnBack(design)
    await saving
    await pool.query(`update builds set status = 'failed', message = $2 where id = $1`, [id, problems[reason]])
  }
}

const problems = {
  busy: 'The AI is busy right now, so this was not finished. It does not count as one of your designs for today. Please try again in a few minutes.',
  unclear: 'I could not build a CRM and a website from that. Try adding who your customers are, what happens with them, and what your website should show.',
  other: 'Something went wrong while building. Please try again.',
}

// Only the stack, because other parts of an error can repeat the description.
const log = (error: unknown) => console.error('A build had a problem:', error instanceof Error ? error.stack : 'unknown')

async function find(userId: string, id?: string): Promise<Build | undefined> {
  const { rows } = await pool.query(
    `select id, status, steps, created_at as "createdAt", description, message, result from builds
     where user_id = $1 and ($2::uuid is null or id = $2) order by created_at desc limit 1`,
    [userId, id],
  )
  if (!rows[0]) return undefined
  const { message, result, ...rest } = rows[0]
  return { ...rest, ...result, ...(message && { message }) }
}

// The latest one, so a page that was closed can find it again.
builds.get('/', async (c) => c.json((await find(c.get('userId'))) ?? null))

builds.get('/:id', async (c) => {
  const id = c.req.param('id')
  const found = isId(id) && (await find(c.get('userId'), id))
  if (!found) throw new Refused(404, 'This build was not found.')
  return c.json(found)
})
