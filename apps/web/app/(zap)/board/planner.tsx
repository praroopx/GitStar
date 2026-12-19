'use client'

import { useState, useSyncExternalStore } from 'react'
import type { CrmObject, CrmRecord } from '../../../../api/src/blueprint'
import { daysOf, iso, leadsOn } from './dates'
import { Icon } from './icons'
import css from './planner.module.css'

// The time of the person who looks, so the server leaves it out.
const everySecond = (tell: () => void) => {
  const timer = setInterval(tell, 1000)
  return () => clearInterval(timer)
}
const useSeconds = () => useSyncExternalStore(everySecond, () => Math.floor(Date.now() / 1000), () => undefined)
const useToday = () => useSyncExternalStore(everySecond, () => iso(new Date()), () => undefined)

const leads = (count: number) => `${count} ${count === 1 ? 'lead' : 'leads'}`

type Props = { object: CrmObject; records: CrmRecord[]; day?: string; onDay: (day?: string) => void }

export function Planner(props: Props) {
  const today = useToday()
  return (
    <div className={css.planner}>
      <Clock due={today ? leadsOn(props.object, props.records, today).length : 0} />
      {today ? <Calendar key={today.slice(0, 7)} today={today} {...props} /> : <div className={css.later} />}
    </div>
  )
}

function Clock({ due }: { due: number }) {
  const seconds = useSeconds()
  const now = seconds === undefined ? undefined : new Date(seconds * 1000)
  const minutes = now ? now.getHours() * 60 + now.getMinutes() : 0
  const hand = (turn: number) => ({ transform: `rotate(${turn}deg)` })
  return (
    <div className={css.clock}>
      <svg viewBox="-60 -60 120 120" aria-hidden="true" data-ready={now && ''}>
        {Array.from({ length: 60 }, (_, i) => (
          <path key={i} d={i % 5 ? 'M0-54v2.5' : 'M0-54v4.5'} style={hand(i * 6)} data-hour={i % 5 ? undefined : ''} />
        ))}
        <path className={css.hand} d="M0 0-2.6-8 0-30 2.6-8Z" style={hand(minutes / 2)} />
        <path className={css.hand} d="M0 0-2.6-8 0-46 2.6-8Z" style={hand(minutes * 6)} />
        <path className={css.second} d="M0 8V-50" style={hand((now?.getSeconds() ?? 0) * 6)} />
        <circle r="3.6" />
      </svg>
      <div>
        <p className={css.time}>{now?.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</p>
        <p>{now?.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'long' })}</p>
        {due > 0 && <p className={css.due}>{leads(due)} for today</p>}
      </div>
    </div>
  )
}

function Calendar({ object, records, day, onDay, today }: Props & { today: string }) {
  const [shift, setShift] = useState(0)
  const month = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 + shift, 1)
  const name = month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
  return (
    <section className={css.calendar} aria-label="Calendar">
      <header>
        <h2 aria-live="polite">{name}</h2>
        <button type="button" aria-label="Month before" onClick={() => setShift(shift - 1)}>
          <Icon name="left" />
        </button>
        <button type="button" aria-label="Month after" onClick={() => setShift(shift + 1)}>
          <Icon name="right" />
        </button>
      </header>
      <div className={css.days}>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((weekday) => (
          <b key={weekday} aria-hidden="true">
            {weekday}
          </b>
        ))}
        {daysOf(month.getFullYear(), month.getMonth()).map((date) => {
          const count = leadsOn(object, records, date).length
          const common = { 'data-out': Number(date.slice(5, 7)) !== month.getMonth() + 1 || undefined, 'aria-current': date === today ? ('date' as const) : undefined }
          const said = new Date(`${date}T00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })
          return count ? (
            <button key={date} type="button" {...common} aria-pressed={date === day} aria-label={`${said}, ${leads(count)}`} title={leads(count)} onClick={() => onDay(date === day ? undefined : date)}>
              {Number(date.slice(8))}
            </button>
          ) : (
            <span key={date} {...common}>
              {Number(date.slice(8))}
            </span>
          )
        })}
      </div>
    </section>
  )
}
