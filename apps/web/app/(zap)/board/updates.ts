import { useEffect, useRef, useState } from 'react'
import type { CrmRecord } from '../../../../api/src/blueprint'

// One lead as it is now, or null when it was deleted. Sent by live.ts in the API.
export type Update = { id: string; object: string; record: CrmRecord | null }

// Returns the same list when there is nothing new, such as for your own change coming back.
export function merge(all: CrmRecord[], { id, record }: Pick<Update, 'id' | 'record'>): CrmRecord[] {
  const known = all.find((r) => r.id === id)
  if (!record) return known ? all.filter((r) => r !== known) : all
  if (!known) return [record, ...all]
  return JSON.stringify(known) === JSON.stringify(record) ? all : all.map((r) => (r === known ? record : r))
}

// Loads the list, and again until it works. News that arrives meanwhile is added, because the list may be older.
export function keepFresh(get: () => Promise<CrmRecord[] | undefined>, show: (list: CrmRecord[]) => void, retry = 3000) {
  let news: Update[] | undefined
  let timer: ReturnType<typeof setTimeout>
  async function load() {
    clearTimeout(timer)
    const missed: Update[] = (news = [])
    const list = await get()
    // A newer load has started, or the page was left.
    if (news !== missed) return
    if (!list) return void (timer = setTimeout(load, retry))
    news = undefined
    show(missed.reduce(merge, list))
  }
  return {
    load,
    hear: (update: Update) => void news?.push(update),
    stop() {
      news = undefined
      clearTimeout(timer)
    },
  }
}

type Hear = {
  ready: () => void // connected, also after being away: load the list again
  update: (update: Update) => void
  refused: () => void // no longer on the team, or signed out
}

const NO_ACCESS = 4403

// Hears about every change in this CRM while the page is open, and connects again by itself. Returns if it is connected now.
export function useUpdates(crm: string, hear: Hear): boolean {
  const [live, setLive] = useState(false)
  const latest = useRef(hear)
  useEffect(() => void (latest.current = hear))

  useEffect(() => {
    let socket: WebSocket
    let timer: ReturnType<typeof setTimeout>
    let tries = 0
    let over = false

    function open() {
      socket = new WebSocket(`${window.location.origin.replace(/^http/, 'ws')}/live/${crm}`)
      socket.onmessage = ({ data }) => {
        const news = JSON.parse(data)
        if (!news.ready) return latest.current.update(news)
        tries = 0
        setLive(true)
        latest.current.ready()
      }
      socket.onclose = ({ code }) => {
        if (over) return
        setLive(false)
        if (code === NO_ACCESS) return latest.current.refused()
        // Waits longer each time, and never the same for everyone, so a server that comes back is not stormed.
        timer = setTimeout(open, Math.min(10_000, 1000 * 2 ** tries++) * (0.5 + Math.random() / 2))
      }
    }
    // Back from sleep or from a place without internet: don't sit out the wait.
    function now() {
      if (document.visibilityState !== 'visible' || socket.readyState !== WebSocket.CLOSED) return
      clearTimeout(timer)
      open()
    }

    open()
    window.addEventListener('online', now)
    document.addEventListener('visibilitychange', now)
    return () => {
      over = true
      clearTimeout(timer)
      socket.close()
      window.removeEventListener('online', now)
      document.removeEventListener('visibilitychange', now)
    }
  }, [crm])
  return live
}
