import { startWorker } from './events.ts'

const stop = await startWorker()
console.log('Worker: sends changes to Kafka, and from there to live updates and automations')
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => stop().finally(() => process.exit(0)))
