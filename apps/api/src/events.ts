import { Admin, Consumer, Producer, stringDeserializers, stringSerializers } from '@platformatic/kafka'
import { Redis } from 'ioredis'
import { setTimeout as sleep } from 'node:timers/promises'
import { transaction } from './db.ts'

// What travels: ids only. Whoever needs more loads it, so nobody's name or number leaves Postgres.
export type Change = { crm: string; object: string; record: string }

const bootstrapBrokers = (process.env.KAFKA_BROKERS ?? '127.0.0.1:9452').split(',')
const topic = process.env.KAFKA_TOPIC ?? 'record-events'
const POLL = 250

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
  console.warn(`${part} can't be reached, so live updates wait. Saving still works. (${error instanceof Error ? error.message || (error as { code?: string }).code : error})`)
}

// Sends events that were not sent yet and returns how many. If `send` fails, they stay waiting.
// If we stop right after sending, they are sent twice, which does no harm: an event only says "look again".
export const relay = (send: (changes: Change[]) => Promise<unknown>): Promise<number> =>
  transaction(async (db) => {
    // "skip locked": another worker is already sending those.
    const { rows } = await db.query<Change & { id: string }>(
      `select id, workspace_id as crm, object_id as object, record_id as record
       from events where sent_at is null order by id limit 500 for update skip locked`,
    )
    if (!rows.length) return 0
    await send(rows.map(({ crm, object, record }) => ({ crm, object, record })))
    await db.query('update events set sent_at = now() where id = any($1)', [rows.map(({ id }) => id)])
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

// Runs two jobs until stopped: Postgres to Kafka, and Kafka to Redis. Each starts again by itself when something breaks.
export async function startWorker(): Promise<() => Promise<void>> {
  const stopping = new AbortController()
  const { signal } = stopping
  const again = async (job: () => Promise<void>) => {
    while (!signal.aborted) {
      try {
        await job()
      } catch (error) {
        if (!signal.aborted) warn('Kafka', error)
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

  const redis = connectRedis()
  async function fanOut() {
    await makeTopic()
    const consumer = new Consumer({ groupId: `${topic}-live`, clientId: 'fan-out', bootstrapBrokers, deserializers: stringDeserializers })
    try {
      const stream = await consumer.consume({ topics: [topic], mode: 'committed', fallbackMode: 'earliest', autocommit: false })
      const stop = () => void stream.close()
      signal.addEventListener('abort', stop, { once: true })
      // We may have been stopped while connecting.
      if (signal.aborted) stop()
      for await (const message of stream) {
        const { crm } = JSON.parse(message.value!) as Change
        await redis.publish(channel(crm), message.value!)
        await message.commit()
      }
      signal.removeEventListener('abort', stop)
    } finally {
      await consumer.close(true).catch(() => {})
    }
  }

  const jobs = [again(send), again(fanOut)]
  return async () => {
    stopping.abort()
    redis.disconnect()
    await Promise.all(jobs)
  }
}
