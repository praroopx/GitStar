// Limits for people who have no account, so all we know of them is their address.
import { getIP } from 'better-auth/api'
import type { Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { auth } from './auth.ts'
import { atMost } from './limit.ts'

export const tooBig = bodyLimit({ maxSize: 64 * 1024, onError: (c) => c.json({ message: 'That is too much at once.' }, 413) })

// The same question for the address a visitor comes from.
export function perAddress(most: number, during: number) {
  const may = atMost(most, during)
  return ({ req }: Context) => may(getIP(req.raw, auth.options) ?? 'unknown')
}
