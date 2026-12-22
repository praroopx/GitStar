import type { ServerWebSocket } from 'bun'
import { auth } from './auth.ts'
import type { CrmRecord } from './blueprint.ts'
import { env, pool } from './db.ts'
import { type Change, channel, connectRedis } from './events.ts'
import { isId, readLead } from './workspace.ts'

type Seat = { crm: string; session: string; user: string }
// Everyone who looks at one CRM through this server. `listening` is done when Redis will tell us about it,
// and `telling` keeps the news in order.
type Room = { seats: Set<ServerWebSocket<Seat>>; listening: Promise<unknown>; telling: Promise<void> }
export type News = { id: string; object: string; record: CrmRecord | null }

const NO_ACCESS = 4403
const TRY_AGAIN = 1013
const PER_PERSON = 20 // open boards, counted on each server

// Which of these sign-ins are still valid and belong to someone on the team.
async function allowed(crm: string, sessions: string[]): Promise<Set<string>> {
  const { rows } = await pool.query<{ id: string }>(
    `select s.id from session s join members m on m.user_id = s."userId"
     where m.workspace_id = $1 and s.id = any($2) and s."expiresAt" > now()`,
    [crm, sessions],
  )
  return new Set(rows.map(({ id }) => id))
}

// Tells browsers about changes. Any number of these can run, each with its own people.
export function startLive(port: number) {
  const rooms = new Map<string, Room>()
  const open = new Map<string, number>() // how many boards each person has open
  const redis = connectRedis()

  redis.on('message', (_, message: string) => {
    const change = JSON.parse(message) as Change
    const room = rooms.get(change.crm)
    if (room) room.telling = room.telling.then(() => tell(room, change))
  })
  // After Redis was away, we may have missed something. "ready" makes each browser load its list again.
  redis.on('ready', async () => {
    if (!rooms.size) return
    await redis.subscribe(...[...rooms.keys()].map(channel))
    for (const { seats } of rooms.values()) for (const seat of seats) seat.send(READY)
  })

  async function tell(room: Room, { crm, object, record }: Change) {
    // Who is here now. Someone who comes in while we ask loads a list that already has this change.
    const seats = [...room.seats]
    try {
      const [may, lead] = await Promise.all([allowed(crm, seats.map((seat) => seat.data.session)), readLead(crm, record)])
      const news = JSON.stringify({ id: record, object, record: lead } satisfies News)
      for (const seat of seats) {
        if (may.has(seat.data.session)) seat.send(news)
        else seat.close(NO_ACCESS, 'No access')
      }
    } catch (error) {
      // They connect again and load their list, so nothing is missed.
      console.error('Could not tell about a change:', error)
      for (const seat of room.seats) seat.close(TRY_AGAIN, 'Try again')
    }
  }

  const server = Bun.serve<Seat>({
    hostname: process.env.HOST ?? '127.0.0.1', // as in index.ts
    port,
    async fetch(request, server) {
      const { pathname } = new URL(request.url)
      if (pathname === '/health') return Response.json({ ok: true })
      const crm = /^\/live\/([^/]+)$/.exec(pathname)?.[1]
      // Browsers send the cookie along from any website, so only our own page may connect.
      if (request.headers.get('origin') !== new URL(env('BETTER_AUTH_URL')).origin) return new Response('Not from here', { status: 403 })
      const session = await auth.api.getSession({ headers: request.headers })
      if (!session) return new Response('Please sign in again.', { status: 401 })
      if (!crm || !isId(crm) || !(await allowed(crm, [session.session.id])).size) return new Response('Not found', { status: 404 })
      const user = session.user.id
      if ((open.get(user) ?? 0) >= PER_PERSON) return new Response('Too many open boards', { status: 429 })
      if (!server.upgrade(request, { data: { crm, session: session.session.id, user } })) return new Response('This address is for WebSockets', { status: 426 })
    },
    websocket: {
      // Bun asks "still there?" before this runs out, which also keeps the web app from closing a quiet connection.
      idleTimeout: 60,
      maxPayloadLength: 1024,
      // Someone too slow to keep up is let go, instead of quietly missing news. They connect again and load their list.
      backpressureLimit: 1024 * 1024,
      closeOnBackpressureLimit: true,
      async open(seat) {
        const { crm, user } = seat.data
        open.set(user, (open.get(user) ?? 0) + 1)
        let room = rooms.get(crm)
        if (!room) rooms.set(crm, (room = { seats: new Set(), listening: redis.subscribe(channel(crm)), telling: Promise.resolve() }))
        room.seats.add(seat)
        // Only now can nothing be missed between loading the list and hearing about changes.
        await room.listening.catch(() => {})
        seat.send(READY)
      },
      close(seat) {
        const { crm, user } = seat.data
        const left = open.get(user)! - 1
        if (left) open.set(user, left)
        else open.delete(user)
        const room = rooms.get(crm)
        room?.seats.delete(seat)
        if (room?.seats.size !== 0) return
        rooms.delete(crm)
        redis.unsubscribe(channel(crm)).catch(() => {})
      },
      // People change things through the API.
      message() {},
    },
  })
  return {
    port: server.port,
    async stop() {
      await server.stop(true)
      redis.disconnect()
    },
  }
}
const READY = JSON.stringify({ ready: true })

if (import.meta.main) {
  const { port } = startLive(Number(process.env.LIVE_PORT ?? 4001))
  console.log(`Live updates on ws://127.0.0.1:${port}`)
}
