import { parseKeys } from '../src/ai.ts'

const live = process.argv.includes('--live')
const baseUrl = process.env.LLM_BASE_URL?.trim().replace(/\/$/, '')
const model = process.env.LLM_MODEL?.trim()
const keys = parseKeys('LLM_')

if (!baseUrl || !model || !keys.length) {
  console.error('Missing LLM_BASE_URL, LLM_MODEL, or LLM_API_KEYS / LLM_API_KEY in apps/api/.env.')
  process.exit(1)
}

const rateHeaders = [
  'x-ratelimit-limit-requests',
  'x-ratelimit-remaining-requests',
  'x-ratelimit-limit-tokens',
  'x-ratelimit-remaining-tokens',
  'x-ratelimit-reset-requests',
  'retry-after',
]

function summarizeHeaders(headers: Headers): string {
  const parts: string[] = []
  for (const name of rateHeaders) {
    const value = headers.get(name)
    if (value) parts.push(`${name.replace('x-ratelimit-', '')}=${value}`)
  }
  return parts.join(', ')
}

console.log(`Checking ${keys.length} key(s) against ${baseUrl} (model: ${model}, mode: ${live ? 'live completion' : 'models list'})`)

let failed = 0
for (let i = 0; i < keys.length; i++) {
  const key = keys[i]!
  const label = `key ${i + 1}/${keys.length}`
  const started = performance.now()
  try {
    const response = live
      ? await fetch(`${baseUrl}/chat/completions`, {
          method: 'POST',
          signal: AbortSignal.timeout(15_000),
          headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
          body: JSON.stringify({
            model,
            messages: [{ role: 'user', content: 'Reply with OK' }],
            max_completion_tokens: 32,
          }),
        })
      : await fetch(`${baseUrl}/models`, {
          signal: AbortSignal.timeout(15_000),
          headers: { authorization: `Bearer ${key}` },
        })
    const ms = Math.round(performance.now() - started)
    const rate = summarizeHeaders(response.headers)

    if (!response.ok) {
      failed++
      const reason = response.status === 401 || response.status === 403 ? 'key refused' : `status ${response.status}`
      console.log(`FAIL ${label}: ${reason} (${ms}ms)${rate ? ` [${rate}]` : ''}`)
      continue
    }

    if (live) {
      console.log(`OK   ${label}: HTTP ${response.status} (${ms}ms)${rate ? ` [${rate}]` : ''}`)
    } else {
      const body = (await response.json().catch(() => null)) as { data?: { id?: string }[] } | null
      const hasModel = body?.data?.some((m) => m.id === model) ?? false
      if (!hasModel) {
        failed++
        console.log(`FAIL ${label}: authenticated, but model "${model}" was not listed (${ms}ms)`)
      } else {
        console.log(`OK   ${label}: authenticated & model available (${ms}ms)${rate ? ` [${rate}]` : ''}`)
      }
    }
  } catch (error) {
    failed++
    const aborted = error instanceof Error && error.name === 'TimeoutError'
    console.log(`FAIL ${label}: ${aborted ? 'timed out' : 'could not connect'}`)
  }
}

console.log(`Summary: ${keys.length - failed}/${keys.length} OK${failed ? `, ${failed} failed` : ''}`)
if (failed) process.exit(1)
