import { expect, test } from 'bun:test'
import { app } from './app.ts'

test('health is ok while the database answers', async () => {
  expect((await app.request('/health')).status).toBe(200)
})

test('health reports a database that does not answer', async () => {
  const api = Bun.spawn(['bun', 'src/index.ts'], {
    // PORT belongs to the web app. Tools that start both apps set it for both, so the API must ignore it.
    env: { ...process.env, DATABASE_URL: 'postgres://crm:crm@127.0.0.1:1/crm', PORT: '1', API_PORT: '0' },
    stdout: 'pipe',
    stderr: 'ignore',
  })
  try {
    let output = ''
    for await (const chunk of api.stdout) {
      output += new TextDecoder().decode(chunk)
      if (/http:\S+:\d+/.test(output)) break
    }
    expect((await fetch(`${output.match(/http:\S+:\d+/)![0]}/health`)).status).toBe(503)
  } finally {
    api.kill()
  }
})
