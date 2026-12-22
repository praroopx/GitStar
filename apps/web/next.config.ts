import type { NextConfig } from 'next'

const config: NextConfig = {
  // A folder with only what the server needs, for the Dockerfile.
  output: 'standalone',
  // These two stop `next dev` from writing an AGENTS.md file into the project.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Next.js gives up after 30 seconds, but the backup AI can need 75.
    proxyTimeout: 120_000,
  },
  // The browser only talks to the web app, so the login cookie belongs to one site and no CORS setup is needed.
  // Live updates go the same way, as a WebSocket.
  rewrites: async () => [
    { source: '/api/:path*', destination: `${process.env.API_URL}/api/:path*` },
    { source: '/live/:path*', destination: `${process.env.LIVE_URL ?? 'http://127.0.0.1:4001'}/live/:path*` },
  ],
}

export default config
