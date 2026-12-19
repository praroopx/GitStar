import { serve } from '@hono/node-server'
import { app } from './app.ts'

// Only this machine can connect: visitors always come through the web app.
serve({ fetch: app.fetch, hostname: '127.0.0.1', port: Number(process.env.PORT ?? 4000) }, ({ port }) =>
  console.log(`API ready on http://127.0.0.1:${port}`),
)
