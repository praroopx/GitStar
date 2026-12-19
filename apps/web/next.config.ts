import type { NextConfig } from 'next'

const config: NextConfig = {
  // These two stop `next dev` from writing an AGENTS.md file into the project.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Next.js gives up after 30 seconds, but the backup AI can need 75.
    proxyTimeout: 120_000,
  },
  // The browser only talks to the web app, so the login cookie belongs to one site and no CORS setup is needed.
  rewrites: async () => [{ source: '/api/:path*', destination: `${process.env.API_URL}/api/:path*` }],
}

export default config
