import { expect, test } from 'bun:test'
import { call, isPublic, post } from './call.ts'

test('only addresses on the public internet are allowed', () => {
  const inside = ['127.0.0.1', '0.0.0.0', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1', '224.0.0.1', '255.255.255.255', '::1', '::', '::ffff:127.0.0.1', '::ffff:8.8.8.8', 'fe80::1', 'fc00::1', 'fd00:ec2::254', '64:ff9b::7f00:1', '2002:7f00:1::', '2001:db8::1', 'not an address']
  expect(inside.filter(isPublic)).toEqual([])
  expect(['8.8.8.8', '172.32.0.1', '100.128.0.1', '2606:4700::1111'].filter((a) => !isPublic(a))).toEqual([])
})

test('a name that leads inside our own network is refused, also when only one of its addresses does', async () => {
  const leadsTo = (...addresses: string[]) => async () => addresses.map((address) => ({ address }))
  for (const [url, resolve] of [
    ['https://hook.example/', leadsTo('10.0.0.5')],
    ['https://hook.example/', leadsTo('8.8.8.8', '127.0.0.1')],
    ['https://hook.example/', leadsTo()],
    ['https://127.0.0.1/', leadsTo('8.8.8.8')],
    ['https://[::1]/', leadsTo('8.8.8.8')],
    ['https://2130706433/', leadsTo('8.8.8.8')],
    ['https://169.254.169.254/latest/meta-data', leadsTo('8.8.8.8')],
  ] as const) {
    await expect(call(url, {}, resolve)).rejects.toThrow('not a public address')
  }
})

test('a name that does not exist is refused in the same words, so nobody can ask which names we have inside', async () => {
  const unknown = () => Promise.reject(Object.assign(new Error('x'), { code: 'ENOTFOUND' }))
  await expect(call('https://kafka/', {}, unknown)).rejects.toThrow('kafka is not a public address')
})

test('a name server that never answers is not waited for', async () => {
  await expect(call('https://hook.example/', {}, () => new Promise(() => {}), 30)).rejects.toThrow('did not answer')
})

test('sends JSON to the address that was checked, and does not follow it elsewhere', async () => {
  const seen: unknown[] = []
  const server = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    async fetch(request) {
      seen.push([request.headers.get('host')?.split(':')[0], request.headers.get('content-type'), await request.json()])
      const { pathname } = new URL(request.url)
      if (pathname === '/else') return Response.redirect('http://127.0.0.1:1/')
      return new Response('x', { status: pathname === '/bad' ? 500 : 200 })
    },
  })
  const at = (path: string) => new URL(`http://no-such-name.example:${server.port}${path}`)
  await post(at('/ok'), '127.0.0.1', { name: 'नमस्ते' })
  expect(seen).toEqual([['no-such-name.example', 'application/json', { name: 'नमस्ते' }]])
  await expect(post(at('/bad'), '127.0.0.1', {})).rejects.toThrow('answered with 500')
  await expect(post(at('/else'), '127.0.0.1', {})).rejects.toThrow('answered with 302')
  // A stopped server has no port any more, and without one this would ask whatever runs on port 80.
  const gone = at('/ok')
  await server.stop(true)
  await expect(post(gone, '127.0.0.1', {})).rejects.toThrow('did not answer')
})
