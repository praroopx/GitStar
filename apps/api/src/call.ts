import { lookup } from 'node:dns/promises'
import { request as http } from 'node:http'
import { request as https } from 'node:https'
import { BlockList, isIP } from 'node:net'

const TIMEOUT = 10_000

// Everything that is not the public internet: this machine, private networks, and the address where cloud servers keep their keys.
const inside = new BlockList()
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) inside.addSubnet(net, bits)
// Two kinds of IPv6 address have an IPv4 address hidden in them.
for (const [net, bits] of [['2001::', 32], ['2001:db8::', 32], ['2002::', 16]] as const) inside.addSubnet(net, bits, 'ipv6')
const outside = new BlockList()
outside.addSubnet('2000::', 3, 'ipv6')

export function isPublic(address: string): boolean {
  if (isIP(address) === 4) return !inside.check(address)
  return isIP(address) === 6 && outside.check(address, 'ipv6') && !inside.check(address, 'ipv6')
}

const find = (name: string): Promise<{ address: string }[]> => lookup(name, { all: true })

// Thrown when trying again can't help.
export class Pointless extends Error {}

// Sends `body` as JSON to a web address someone typed. It must not reach anything of our own.
export async function call(url: string, body: unknown, resolve = find): Promise<void> {
  const target = new URL(url)
  const name = target.hostname.replace(/^\[|\]$/g, '')
  const addresses = isIP(name) ? [name] : (await resolve(name).catch(() => Promise.reject(new Error(`${name} was not found`)))).map((a) => a.address)
  if (target.protocol !== 'https:' || !addresses.length || !addresses.every(isPublic)) throw new Pointless(`${name} is not a public address`)
  await post(target, addresses[0]!, body)
}

// Connects to exactly this address, so the name can't lead somewhere else since it was checked.
export const post = (url: URL, address: string, body: unknown): Promise<void> =>
  new Promise((resolve, reject) => {
    const name = url.hostname
    const text = JSON.stringify(body)
    const family = isIP(address)
    const request = (url.protocol === 'https:' ? https : http)(
      url,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text), 'user-agent': 'Zapfront' },
        lookup: (_name, options, done: any) => (options.all ? done(null, [{ address, family }]) : done(null, address, family)),
      },
      (response) => {
        const { statusCode = 0 } = response
        // Nobody reads the answer, however long it is. Being sent on to another address counts as a no.
        response.destroy()
        clearTimeout(timer)
        if (statusCode >= 200 && statusCode < 300) resolve()
        else reject(new Error(`${name} answered with ${statusCode}`))
      },
    )
    const no = () => {
      clearTimeout(timer)
      request.destroy()
      reject(new Error(`${name} did not answer`))
    }
    const timer = setTimeout(no, TIMEOUT)
    request.on('error', no)
    request.end(text)
  })
