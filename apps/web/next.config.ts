import type { NextConfig } from 'next'

const config: NextConfig = {
  // The browser only talks to the web app, so the login cookie belongs to one site and no CORS setup is needed.
  rewrites: async () => [{ source: '/api/:path*', destination: `${process.env.API_URL}/api/:path*` }],
}

export default config
