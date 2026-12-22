'use client'

import { type SubmitEvent, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Awning, opening, Shutter } from '../street/street'
import css from './counter.module.css'
import page from './first-page.module.css'
import { useLive } from './live'

type Lead = [name: string, about: string, note: string]

const board: [stage: string, ...leads: Lead[]][] = [
  ['New Lead', ['Ananya Iyer', 'Class 10, Maths', 'Added by hand']],
  ['Demo Scheduled', ['Kabir Shaikh', 'Class 10, Both', 'Demo 21 Dec'], ['Tanvi Deshpande', 'Class 8, Maths', 'Demo 22 Dec']],
  ['Demo Completed', ['Rohit Kumar', 'Class 8, Maths', 'Demo 18 Dec']],
  ['Awaiting Decision', ['Dev Pawar', 'Class 10, Both', 'Demo 17 Dec']],
  ['Follow Up', ['Sneha Patel', 'Class 9, Science', 'Demo 16 Dec'], ['Nikhil Gaikwad', 'Class 8, Both', 'Demo 14 Dec']],
  ['Enrolled', ['Zoya Khan', 'Class 9, Both', '₹4,500']],
  ['Payment Pending', ['Omkar Bhosale', 'Class 10, Maths', 'Due 5 Dec']],
]

// The same business from both sides: its website on the street, and its CRM behind the counter.
export function Counter() {
  const live = useLive()
  const behind = useRef<HTMLDivElement>(null)
  const [sent, setSent] = useState<Lead[]>([])

  function send(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    const name = String(values.get('name')).trim()
    if (!name) return form.querySelector('input')!.focus()
    flushSync(() => setSent((all) => [[name, `${values.get('class')}, ${values.get('subject')}`, 'From the website'], ...all]))
    const card = behind.current!.querySelector<HTMLElement>('[data-new]')!
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) fly(form.querySelector('button')!, card, behind.current!)
    // On a phone the board is further down.
    card.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  return (
    <section id="counter" className={css.counter}>
      <div className={css.outside}>
        <div className={css.words}>
          <h2>A parent fills in the form. The lead is already in the right list.</h2>
          <p>The street sees your website: what you do, what it costs, and a form for each kind of lead. A new website stays closed until you publish it.</p>
          <label className={css.publish}>
            <input type="checkbox" role="switch" defaultChecked aria-describedby="site-state" />
            Publish the website
          </label>
          <p id="site-state" className={css.state} role="status">
            <span>Published. Anyone with the link can open it.</span>
            <span>Not published. Only you and your team can see it.</span>
          </p>
        </div>
        <div className={css.shop}>
          <Awning a="marigold" />
          <div className={`${opening} ${css.window}`}>
            <div className={css.site}>
              <div className={css.title}>
                <strong>Bright Steps Coaching</strong>
                <span>Maths &amp; Science coaching for Class&nbsp;8–{'\u2060'}10 in Kothrud, Pune.</span>
              </div>
              <form className={css.form} onSubmit={send} inert={!live}>
                <h3>Book a Free Demo Class</h3>
                <div>
                  <label>
                    Name
                    <input name="name" defaultValue="Ishaan Kulkarni" autoComplete="off" maxLength={24} required />
                  </label>
                  <label>
                    Phone
                    <input name="phone" type="tel" defaultValue="98765 43210" autoComplete="off" maxLength={16} />
                  </label>
                  <label>
                    Child Class
                    <select name="class" defaultValue="Class 9">
                      <option>Class 8</option>
                      <option>Class 9</option>
                      <option>Class 10</option>
                    </select>
                  </label>
                  <label>
                    Subject
                    <select name="subject" defaultValue="Both">
                      <option>Maths</option>
                      <option>Science</option>
                      <option>Both</option>
                    </select>
                  </label>
                </div>
                <button className={page.btn}>Book Demo</button>
              </form>
              <div className={css.fees}>
                <h3>What We Offer</h3>
                <ul role="list">
                  <li>
                    One subject <b>₹2,500 a month</b>
                  </li>
                  <li>
                    Maths and Science <b>₹4,500 a month</b>
                  </li>
                  <li>
                    Crash course, Class 10 <b>₹6,000</b>
                  </li>
                </ul>
              </div>
            </div>
            <Shutter name="Closed" />
          </div>
        </div>
      </div>

      <div className={css.behind} ref={behind}>
        <div className={css.words}>
          <h3>Behind the counter</h3>
          <p>You work here, in the CRM. Each column is a stage, made from how you said you work. Move a lead along as things happen.</p>
        </div>
        <div className={css.glass}>
          <p className={css.bar}>
            <strong>Bright Steps CRM</strong>
            <span>Monthly Students</span>
          </p>
          <div className={css.board} tabIndex={0} role="region" aria-label="Part of the Monthly Students board">
            {board.map(([stage, ...waiting], i) => {
              const leads = i ? waiting : [...sent, ...waiting]
              return (
                <section key={stage}>
                  <h4>
                    {stage} <small>{leads.length}</small>
                  </h4>
                  <ul role="list">
                    {leads.map(([name, about, note], k) => (
                      <li key={leads.length - k} className={css.card} data-new={(!i && !k && sent.length > 0) || undefined}>
                        <b>{name}</b>
                        <span>{about}</span>
                        <span>{note}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )
            })}
          </div>
        </div>
        <p className={css.said} role="status">
          {sent[0] && `${sent[0][0]} is now in Monthly Students, at New Lead.`}
        </p>
      </div>
    </section>
  )
}

// A copy flies, because the board cuts off whatever leaves it.
function fly(from: Element, card: HTMLElement, over: Element) {
  const [start, end, base] = [from, card, over].map((part) => part!.getBoundingClientRect()) as [DOMRect, DOMRect, DOMRect]
  const copy = card.cloneNode(true) as HTMLElement
  copy.ariaHidden = 'true'
  copy.removeAttribute('data-new')
  Object.assign(copy.style, { position: 'absolute', zIndex: 5, left: `${end.left - base.left}px`, top: `${end.top - base.top}px`, width: `${end.width}px` })
  over.append(copy)
  const time = { duration: 1000, easing: 'cubic-bezier(.16, 1, .3, 1)' }
  card.animate({ opacity: [0, 0] }, time)
  copy.animate({ transform: [`translate(${start.left - end.left}px, ${start.top - end.top}px)`, 'none'] }, time).onfinish = () => copy.remove()
}
