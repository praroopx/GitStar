'use client'

import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react'
import { BRAND } from '../../brand'
import page from '../first-page/first-page.module.css'
import { useLive } from '../first-page/live'
import { opening, Shutter } from '../street/street'
import { contrast, hex, readable } from './contrast'
import css from './design.module.css'
import type { Paint } from './paints'

type Seen = { hex: string; texts: number[] }

// A list of colours. It reads each one, and the text on it, from the page itself, and copies the one you press.
export function Paints({ paints, className }: { paints: Paint[]; className?: string }) {
  const list = useRef<HTMLUListElement>(null)
  const [seen, setSeen] = useState<Seen[]>()
  const [copied, setCopied] = useState<{ name: string; hex: string; ok: boolean }>()

  useEffect(() => {
    setSeen(
      [...list.current!.children].map((row) => {
        const back = getComputedStyle(row.firstElementChild!).backgroundColor
        return { hex: hex(back), texts: [...row.querySelectorAll('[data-text]')].map((text) => contrast(getComputedStyle(text).color, back)) }
      }),
    )
  }, [])

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(undefined), 4000)
    return () => clearTimeout(timer)
  }, [copied])

  async function copy(name: string, code: string) {
    // Browsers have no clipboard on an address without https.
    const ok = await navigator.clipboard?.writeText(code).then(() => true, () => false)
    setCopied({ name, hex: code, ok: ok ?? false })
  }

  return (
    <>
      <ul role="list" className={`${css.paints} ${className}`} ref={list}>
        {paints.map(({ token, name, job, on = 'ink', texts = [] }, i) => (
          <li key={token} style={{ '--on': `var(--${on})` } as CSSProperties}>
            <span className={css.colour} style={{ background: `var(--${token})` }} />
            <strong>{name}</strong>
            <span className={css.job}>{job}</span>
            {texts.length > 0 && (
              <ul role="list" className={css.texts} aria-label={`Text on ${name}`}>
                {texts.map(([text, called], k) => {
                  const ratio = seen?.[i]!.texts[k]
                  return (
                    <li key={text}>
                      <span data-text aria-hidden="true" style={{ color: `var(--${text})` }}>
                        Aa
                      </span>{' '}
                      {called}
                      {/* Rounded down, so 4.49 never looks like enough. */}
                      {ratio && <b>{(Math.floor(ratio * 10) / 10).toFixed(1)}</b>}
                      {ratio && ratio < readable && ' too low'}
                    </li>
                  )
                })}
              </ul>
            )}
            {seen ? (
              <button type="button" onClick={() => copy(name, seen[i]!.hex)}>
                {copied?.ok && copied.name === name ? 'Copied' : seen[i]!.hex}
                <span className={page.hidden}>, copy {name}</span>
              </button>
            ) : (
              <code>--{token}</code>
            )}
          </li>
        ))}
      </ul>
      <p role="status" className={copied && !copied.ok ? css.failed : page.hidden}>
        {copied && (copied.ok ? `${copied.name}, ${copied.hex}, is copied.` : `This browser did not let us copy. ${copied.name} is ${copied.hex}.`)}
      </p>
    </>
  )
}

// Some words in a style, and what that style is on this screen right now.
export function Sample({ className, children }: { className: string; children: ReactNode }) {
  const words = useRef<HTMLParagraphElement>(null)
  const [facts, setFacts] = useState('')

  useEffect(() => {
    const read = () => {
      const { fontSize, fontWeight, fontStretch } = getComputedStyle(words.current!)
      setFacts(`${Math.round(parseFloat(fontSize))} pixels\nweight ${fontWeight}, width ${parseFloat(fontStretch)}`)
    }
    read()
    addEventListener('resize', read)
    return () => removeEventListener('resize', read)
  }, [])

  return (
    <div className={css.sample}>
      <p ref={words} className={className}>
        {children}
      </p>
      <small>{facts}</small>
    </div>
  )
}

// The shutter, as often as you like. A new key puts in a new one, and that one rolls up.
export function Roll({ children }: { children: ReactNode }) {
  const live = useLive()
  const room = useRef<HTMLDivElement>(null)
  const [rolls, setRolls] = useState(0)
  const [facts, setFacts] = useState('')

  useEffect(() => {
    const { animationName, animationDuration, animationTimingFunction } = getComputedStyle(room.current!.lastElementChild!)
    if (animationName !== 'none') setFacts(`${parseFloat(animationDuration)} seconds, ${animationTimingFunction}`)
  }, [])

  return (
    <>
      <div className={`${opening} ${css.room}`} ref={room}>
        {children}
        <Shutter key={rolls} open name={BRAND} />
      </div>
      <div className={css.again}>
        {live && (
          <button type="button" className={`${page.btn} ${css.quiet}`} onClick={() => setRolls(rolls + 1)}>
            Roll it up again
          </button>
        )}
        <p>{facts}</p>
        <p className={css.still}>Your device asks for less movement, so here the shutter is simply open.</p>
      </div>
    </>
  )
}
