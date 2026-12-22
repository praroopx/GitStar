import { Admin, Consumer, Producer, stringDeserializers, stringSerializers } from '@platformatic/kafka'
import { Redis } from 'ioredis'
import { setTimeout as sleep } from 'node:timers/promises'
import { match, perform, sweep } from './automate.ts'
import { transaction } from './db.ts'
import { forgetGuests } from './start.ts'

// What travels: ids only. Whoever needs more loads it, so nobody's name or number leaves Postgres.
export type Change = { event: string; crm: string; object: string; record: string }

const bootstrapBrokers = (process.env.KAFKA_BROKERS ?? '127.0.0.1:9452').split(',')
const topic = process.env.KAFKA_TOPIC ?? 'record-events'
const POLL = 250
const MINUTE = 60_000

export const channel = (crm: string) => `crm:${crm}`

// Keeps trying to connect, and lets commands wait until it has.
export function connectRedis() {
  const redis = new Redis(process.env.REDIS_URL ?? 'redis://127.0.0.1:6452', { maxRetriesPerRequest: null })
  redis.on('error', (error) => warn('Redis', error))
  redis.on('ready', () => down.delete('Redis'))
  return redis
}

// The first time only, because a part that is down would fill the log.
const down = new Set<string>()
function warn(part: string, error: unknown) {
  if (down.has(part)) return
  down.add(part)
  console.warn(`${part} can't be reached, so live updates and automations wait. Saving still works. (${error instanceof Error ? error.message || (error as { code?: string }).code : error})`)
}

// Sends events that were not sent yet and returns how many. If `send` fails, they stay waiting.
// If we stop right after sending, they are sent twice, which does no harm: an event only says "look again".
export const relay = (send: (changes: Change[]) => Promise<unknown>): Promise<number> =>
  transaction(async (db) => {
    // "skip locked": another worker is already sending those.
    const { rows } = await db.query<Change>(
      `select id as event, workspace_id as crm, object_id as object, record_id as record
       from events where sent_at is null order by id limit 500 for update skip locked`,
    )
    if (!rows.length) return 0
    await send(rows)
    await db.query('update events set sent_at = now() where id = any($1)', [rows.map(({ event }) => event)])
    return rows.length
  })

async function makeTopic() {
  const admin = new Admin({ clientId: 'worker', bootstrapBrokers })
  try {
    const exists = async () => (await admin.listTopics()).includes(topic)
    if (await exists()) return
    await admin.createTopics({ topics: [topic], partitions: 3, replicas: 1 }).catch(async (error) => {
      // Someone else may have made it in the meantime.
      if (!(await exists())) throw error
    })
  } finally {
    await admin.close()
  }
}

// For tests, which use a topic of their own.
export async function dropTopic() {
  const admin = new Admin({ clientId: 'worker', bootstrapBrokers })
  await admin.deleteTopics({ topics: [topic] })
  await admin.close()
}

// Runs these jobs until stopped. Each starts again by itself when something breaks:
// Postgres to Kafka, Kafka to Redis for live updates, Kafka to automations, and then doing what automations ask.
export async function startWorker(): Promise<() => Promise<void>> {
  const stopping = new AbortController()
  const { signal } = stopping
  const again = async (part: string, job: () => Promise<void>) => {
    while (!signal.aborted) {
      try {
        await job()
      } catch (error) {
        if (!signal.aborted) warn(part, error)
      }
      await sleep(1000, undefined, { signal }).catch(() => {})
    }
  }

  async function send() {
    await makeTopic()
    const producer = new Producer({ clientId: 'relay', bootstrapBrokers, serializers: stringSerializers })
    try {
      while (!signal.aborted) {
        const sent = await relay((changes) => producer.send({ messages: changes.map((change) => ({ topic, key: change.crm, value: JSON.stringify(change) })), acks: -1 }))
        down.delete('Kafka')
        // shortcut: looks 4 times a second, use Postgres LISTEN when that is too slow or too much work
        if (!sent) await sleep(POLL, undefined, { signal }).catch(() => {})
      }
    } finally {
      await producer.close().catch(() => {})
    }
  }

  // Each group reads every change once, at its own speed.
  async function read(group: string, each: (change: Change, text: string) => Promise<unknown>) {
    await makeTopic()
    const consumer = new Consumer({ groupId: `${topic}-${group}`, clientId: group, bootstrapBrokers, deserializers: stringDeserializers })
    try {
      const stream = await consumer.consume({ topics: [topic], mode: 'committed', fallbackMode: 'earliest', autocommit: false })
      const stop = () => void stream.close()
      signal.addEventListener('abort', stop, { once: true })
      // We may have been stopped while connecting.
      if (signal.aborted) stop()
      for await (const message of stream) {
        await each(JSON.parse(message.value!) as Change, message.value!)
        await message.commit()
      }
      signal.removeEventListener('abort', stop)
    } finally {
      await consumer.close(true).catch(() => {})
    }
  }

  async function every(wait: number, job: () => Promise<unknown>) {
    while (!signal.aborted) {
      await job()
      down.delete('Postgres')
      await sleep(wait, undefined, { signal }).catch(() => {})
    }
  }

  const redis = connectRedis()
  const jobs = [
    again('Kafka', send),
    again('Kafka', () => read('live', ({ crm }, text) => redis.publish(channel(crm), text))),
    // Changes sent before automations existed have no event number.
    again('Kafka', () => read('automations', async ({ event }) => event && match(event))),
    again('Postgres', () => every(MINUTE, sweep)),
    again('Postgres', () => every(60 * MINUTE, forgetGuests)),
    // Side by side, so a slow web address only holds up one of them.
    ...Array.from({ length: 4 }, () =>
      again('Postgres', () =>
        every(1000, async () => {
          while (!signal.aborted && (await perform()));
        }),
      ),
    ),
  ]
  return async () => {
    stopping.abort()
    redis.disconnect()
    await Promise.all(jobs)
  }
}
