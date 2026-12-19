import { app } from './app.ts'

// Bun starts a server from this export.
export default {
  // Only this machine can connect: visitors always come through the web app.
  hostname: '127.0.0.1',
  port: Number(process.env.PORT ?? 4000),
  fetch: app.fetch,
}
