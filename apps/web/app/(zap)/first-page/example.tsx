'use client'

import { type SubmitEvent, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { kindClass } from '../kinds'
import { Bands } from './bands'
import css from './first-page.module.css'
import { useLive } from './live'

type Lead = { name: string; note: string }
const kinds = [
  {
    words: 'regular monthly students,',
    form: 'Book a Free Demo Class',
    button: 'Book Demo',
    name: ['Name', 'Ishaan Kulkarni'],
    note: ['Child Class', 'Class 9', 'Class 8', 'Class 10'],
    list: 'Monthly Students',
    stages: 10,
    leads: [['Demo Completed', 'Rohit Kumar', 'Class 8'], ['Follow Up', 'Sneha Patel', 'Class 9']],
  },
  {
    words: 'crash course students,',
    form: 'Crash Course Interest',
    button: 'Book Demo',
    name: ['Name', 'Tanvi Deshpande'],
    note: ['Subject', 'Maths', 'Science', 'Both'],
    list: 'Crash Course Students',
    stages: 10,
    leads: [['Demo Completed', 'Vikram Singh', 'Maths'], ['Enrolled', 'Pooja Rao', 'Science']],
  },
  {
    words: 'and schools that want our teachers to take weekend workshops.',
    form: 'School Workshop Request',
    button: 'Submit',
    name: ['School Name', 'Sahyadri School'],
    note: ['Principal Name', 'Mrs. Phadke'],
    list: 'School Workshop Leads',
    stages: 9,
    leads: [['Proposal Sent', 'St. Mary’s High', 'Mr. Thomas'], ['Signed', 'Green Valley', 'Ms. Kapoor']],
  },
]

// The owner's words, the website and the CRM side by side. A lead sent from a form here lands in its list.
export function Example() {
  const live = useLive()
  const bench = useRef<HTMLDivElement>(null)
  const [landed, setLanded] = useState<(Lead | undefined)[]>([])
  const [said, setSaid] = useState('')
  const show = useRef<AbortController>(undefined)

  // Once the shop is open, each form you can see sends one lead by itself. Whoever touches the example takes over.
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const mine = (show.current = new AbortController())
    const forms = [...bench.current!.querySelectorAll('form')]
    const watch = new IntersectionObserver(
      (seen) => {
        let turn = 0
        for (const { target, isIntersecting } of seen) {
          if (!isIntersecting) continue
          watch.unobserve(target)
          const form = target as HTMLFormElement
          const i = forms.indexOf(form)
          const timer = setTimeout(
            () => {
              form.querySelector('button')!.animate({ transform: ['none', 'scale(0.93)', 'none'] }, 260)
              land(form, i)
            },
            Math.max(400, 3400 - performance.now()) + turn++ * 1300,
          )
          mine.signal.addEventListener('abort', () => clearTimeout(timer))
        }
      },
      { threshold: 0.7 },
    )
    forms.forEach((form) => watch.observe(form))
    mine.signal.addEventListener('abort', () => watch.disconnect())
    return () => mine.abort()
  }, [])

  const stop = () => show.current?.abort()

  function send(event: SubmitEvent<HTMLFormElement>, i: number) {
    event.preventDefault()
    const form = event.currentTarget
    const name = land(form, i)
    if (!name) return form.querySelector('input')!.focus()
    setSaid(`${name} is now in ${kinds[i]!.list}, at New Lead.`)
  }

  function land(form: HTMLFormElement, i: number) {
    const values = new FormData(form)
    const name = String(values.get('name')).trim()
    if (!name) return
    const start = form.querySelector('button')!.getBoundingClientRect()
    flushSync(() => setLanded((all) => kinds.map((_, k) => (k === i ? { name, note: String(values.get('note')).trim() } : all[k]))))
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return name
    const slip = bench.current!.querySelector(`#list-${i} [data-new]`)!
    const end = slip.getBoundingClientRect()
    slip.getAnimations().forEach((running) => running.cancel())
    slip.animate({ transform: [`translate(${start.left - end.left}px, ${start.top - end.top}px)`, 'none'] }, { duration: 900, easing: 'cubic-bezier(.65, 0, .2, 1)' })
    return name
  }

  return (
    <div className={css.example} ref={bench} onPointerDown={stop} onFocus={stop}>
      <div className={css.stage}>
        <h2>What the owner wrote</h2>
        <div className={`${css.sheet} ${css.story}`}>
          <p>Many leads are lost because nobody remembers to call back.</p>
          <p>We get three types of leads:</p>
          <div className={css.trio}>
            {kinds.map(({ words }, i) => (
              <div key={words} className={`${css.fill} ${kindClass(i)}`} data-to={`form-${i}`}>
                {words}
              </div>
            ))}
          </div>
          <p className={css.more}>Schools are very different, because we talk to a principal, agree a date and a price, and send an invoice.</p>
        </div>
      </div>

      <div className={css.stage}>
        <h2>The website it made</h2>
        <div className={css.sheet}>
          <p className={css.title}>
            <strong>Bright Steps Coaching</strong>
            <span>Maths &amp; Science coaching for Class 8–10 in Kothrud, Pune.</span>
          </p>
          <div className={css.trio}>
            {kinds.map(({ form, button, name, note }, i) => (
              <form key={form} id={`form-${i}`} className={`${css.fill} ${css.mini} ${kindClass(i)}`} data-to={`list-${i}`} onSubmit={(event) => send(event, i)} inert={!live}>
                <h3>{form}</h3>
                <div className={css.fields}>
                  <label>
                    {name[0]}
                    <input name="name" defaultValue={name[1]} autoComplete="off" maxLength={24} required />
                  </label>
                  <label>
                    {note[0]}
                    {note.length > 2 ? (
                      <select name="note">
                        {note.slice(1).map((option) => (
                          <option key={option}>{option}</option>
                        ))}
                      </select>
                    ) : (
                      <input name="note" defaultValue={note[1]} autoComplete="off" maxLength={20} />
                    )}
                  </label>
                  <button className={css.btn}>{button}</button>
                </div>
              </form>
            ))}
          </div>
        </div>
      </div>

      <div className={css.stage}>
        <h2>The CRM it made</h2>
        <div className={css.sheet}>
          <p className={css.title}>
            <strong>Bright Steps CRM</strong>
            <span>{live ? 'Press Book Demo, and the lead lands here.' : 'Each form fills its own list.'}</span>
          </p>
          <div className={css.trio}>
            {kinds.map(({ list, stages, leads }, i) => (
              <section key={list} id={`list-${i}`} className={`${css.fill} ${css.lane} ${kindClass(i)}`}>
                <h3>
                  {list} <span>{stages} stages</span>
                </h3>
                <ol>
                  <li>
                    New Lead
                    {landed[i] && (
                      <span className={css.slip} data-new>
                        {landed[i].name}
                        <small>{landed[i].note}</small>
                      </span>
                    )}
                  </li>
                  {leads.map(([stage, name, note]) => (
                    <li key={stage}>
                      {stage}
                      <span className={css.slip}>
                        {name}
                        <small>{note}</small>
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        </div>
        <p className={css.hidden} role="status">
          {said}
        </p>
      </div>
      <Bands />
    </div>
  )
}
