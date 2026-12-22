// Makes a question that says yes at most `most` times about one key, in the last `during` milliseconds.
// shortcut: counts live in this process's memory, move to shared storage when there are two API servers
export function atMost(most: number, during: number) {
  const past = new Map<string, number[]>() // when each key was last told yes, the quietest key first
  return (key: string) => {
    const since = Date.now() - during
    for (const [quietest, times] of past) {
      // Never more than 10,000, also when someone makes up keys.
      if (times.at(-1)! > since && past.size < 10_000) break
      past.delete(quietest)
    }
    const times = (past.get(key) ?? []).filter((time) => time > since)
    if (times.length >= most) return false
    past.delete(key)
    past.set(key, [...times, Date.now()])
    return true
  }
}
