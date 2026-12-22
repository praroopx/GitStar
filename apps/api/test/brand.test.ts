import { expect, test } from 'bun:test'
import { app } from '../src/app.ts'
import { invite, person, personWithCrm, teammate } from './people.ts'
import coaching from './coaching.json' with { type: 'json' }

// The first bytes of real pictures, with something after them.
const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])
const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
const webp = new TextEncoder().encode('RIFF1234WEBPVP8 ')

const put = async ({ cookie, crm }: { cookie: string; crm: string }, bytes: Uint8Array, type = 'image/png') => {
  const response = await app.request(`/api/crm/${crm}/logo`, { method: 'PUT', headers: { cookie, 'content-type': type }, body: bytes as BodyInit })
  return { status: response.status, body: (await response.json()) as { logo: string; message: string } }
}

test('an owner gives the CRM another name', async () => {
  const owner = await personWithCrm()
  const rename = (name: unknown, who = owner) => who.call('PATCH', `crm/${owner.crm}`, { name })
  expect((await rename('  कोचिंग Pune ')).status).toBe(204)
  expect((await owner.call('GET', `crm/${owner.crm}`)).body.name).toBe('कोचिंग Pune')
  expect((await owner.call('GET', 'crm')).body[0].name).toBe('कोचिंग Pune')
  for (const name of ['', '   ', 'x'.repeat(61), 'a\0b', 7, null]) expect([name, (await rename(name)).status]).toEqual([name, 400])

  for (const [role, status] of [['member', 403], ['viewer', 403]] as const) expect((await (await teammate(owner, role)).call('PATCH', `crm/${owner.crm}`, { name: 'Mine' })).status).toBe(status)
  expect((await rename('Mine', await personWithCrm())).status).toBe(404)
  expect((await owner.call('GET', `crm/${owner.crm}`)).body.name).toBe('कोचिंग Pune')
})

test('a logo is what its first bytes say, and everyone can load it', async () => {
  const owner = await personWithCrm()
  expect((await owner.call('GET', `crm/${owner.crm}`)).body.logo).toBeNull()
  const seen = new Set<string>()
  // The type in the request says something else each time, and doesn't count.
  for (const [bytes, claimed, type] of [[png, 'text/html', 'image/png'], [jpeg, 'image/svg+xml', 'image/jpeg'], [webp, 'image/png', 'image/webp']] as const) {
    const { status, body } = await put(owner, bytes, claimed)
    expect([status, body.logo]).toEqual([200, expect.stringMatching(/^\/api\/logo\/[0-9a-f-]{36}$/)])
    const picture = await app.request(body.logo)
    expect(picture.status).toBe(200)
    expect(new Uint8Array(await picture.arrayBuffer())).toEqual(bytes)
    expect(Object.fromEntries(['content-type', 'x-content-type-options', 'content-security-policy', 'cache-control'].map((name) => [name, picture.headers.get(name)]))).toEqual({
      'content-type': type,
      'x-content-type-options': 'nosniff',
      'content-security-policy': `default-src 'none'`,
      'cache-control': 'public, max-age=31536000, immutable',
    })
    // Browsers keep a picture for a year, so a new one has a new address, and the old one is gone.
    for (const old of seen) expect((await app.request(old)).status).toBe(404)
    seen.add(body.logo)
  }
  expect(seen.size).toBe(3)
})

test('anything that is not a small picture is refused', async () => {
  const owner = await personWithCrm()
  const text = (words: string) => new TextEncoder().encode(words)
  const wrong = [text('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), text('<!doctype html>'), text('GIF89a'), text('RIFF1234WAVE'), text(''), png.slice(0, 4), text(' \x89PNG')]
  for (const bytes of wrong) expect([new TextDecoder().decode(bytes), (await put(owner, bytes)).status]).toEqual([new TextDecoder().decode(bytes), 400])
  const sized = (size: number) => {
    const bytes = new Uint8Array(size)
    bytes.set(png)
    return bytes
  }
  for (const size of [300 * 1024 + 1, 2 * 1024 * 1024]) expect((await put(owner, sized(size))).status).toBe(413)
  expect((await owner.call('GET', `crm/${owner.crm}`)).body.logo).toBeNull()
  expect((await put(owner, sized(300 * 1024))).status).toBe(200)
  for (const id of ['nope', crypto.randomUUID(), '%00']) expect([id, (await app.request(`/api/logo/${id}`)).status]).toEqual([id, 404])
})

test('only owners change or remove a logo', async () => {
  const owner = await personWithCrm()
  const { logo } = (await put(owner, png)).body
  for (const role of ['member', 'viewer']) {
    const someone = { ...(await teammate(owner, role)), crm: owner.crm }
    expect((await put(someone, jpeg)).status).toBe(403)
    expect((await someone.call('DELETE', `crm/${owner.crm}/logo`)).status).toBe(403)
  }
  const other = { ...(await personWithCrm()), crm: owner.crm }
  expect((await put(other, jpeg)).status).toBe(404)
  expect((await other.call('DELETE', `crm/${owner.crm}/logo`)).status).toBe(404)
  expect((await put({ cookie: '', crm: owner.crm }, jpeg)).status).toBe(401)
  expect((await app.request(logo)).status).toBe(200)

  expect((await owner.call('DELETE', `crm/${owner.crm}/logo`)).status).toBe(204)
  expect((await app.request(logo)).status).toBe(404)
  expect((await owner.call('GET', `crm/${owner.crm}`)).body.logo).toBeNull()
})

test('the logo is on the list of CRMs, on the website and on an invite', async () => {
  const owner = await person()
  const [crm, bare] = [crypto.randomUUID(), crypto.randomUUID()]
  for (const id of [bare, crm]) await owner.call('POST', 'crm', { id, draft: coaching.crm, site: coaching.site })
  const { logo } = (await put({ ...owner, crm }, png)).body
  for (const [id, expected] of [[crm, logo], [bare, null]] as const) {
    expect((await owner.call('GET', 'crm')).body.find((one: any) => one.id === id).logo).toBe(expected)
    await owner.call('PATCH', `crm/${id}/site`, { published: true })
    const site = (await owner.call('GET', `crm/${id}/site`)).body
    expect(site.logo).toBe(expected)
    expect(((await (await app.request(`/api/site/${site.slug}`)).json()) as any).logo).toBe(expected)
    const guest = await person()
    expect((await guest.call('GET', `join/${await invite({ ...owner, crm: id }, 'viewer')}`)).body.logo).toBe(expected)
  }
})
