// Limits for people who have no account, so all we know of them is their address.
import { getIP } from 'better-auth/api'
import type { Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { auth } from './auth.ts'

export const tooBig = bodyLimit({ maxSize: 64 * 1024, onError: (c) => c.json({ message: 'That is too much at once.' }, 413) })

// Makes a question that says yes at most `most` times to one address, in the last `during` milliseconds.
// shortcut: counts live in this process's memory, move to shared storage when there are two API servers
export function perAddress(most: number, during: number) {
  const past = new Map<string, number[]>() // when each address was last told yes, the quietest address first
  return ({ req }: Context) => {
    const address = getIP(req.raw, auth.options) ?? 'unknown'
    const since = Date.now() - during
    for (const [quietest, times] of past) {
      // Never more than 10,000, also when someone makes up addresses.
      if (times.at(-1)! > since && past.size < 10_000) break
      past.delete(quietest)
    }
    const times = (past.get(address) ?? []).filter((time) => time > since)
    if (times.length >= most) return false
    past.delete(address)
    past.set(address, [...times, Date.now()])
    return true
  }
}
