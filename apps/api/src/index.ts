import { app } from './app.ts'

// Bun starts a server from this export.
export default {
  // Only this machine can connect: visitors always come through the web app. In a container, HOST lets the other containers in.
  hostname: process.env.HOST ?? '127.0.0.1',
  port: Number(process.env.API_PORT ?? 4000),
  // Bun drops silent requests after 10 seconds, but the backup AI can need 75.
  idleTimeout: 120,
  fetch: app.fetch,
}
