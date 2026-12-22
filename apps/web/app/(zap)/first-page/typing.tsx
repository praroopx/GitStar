'use client'

import { type KeyboardEvent, type SubmitEvent, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { kindClass } from '../kinds'
import { painted } from '../street/street'
import shared from './first-page.module.css'
import { useLive } from './live'
import css from './typing.module.css'

type Step = 'school' | 'rename' | 'stage' | 'fee'
const steps: Step[] = ['school', 'rename', 'stage', 'fee']

const demo = (done: Step[]) => (done.includes('rename') ? 'Trial class' : 'Demo')

// What is typed, and the answer in the same words as the real one (describe in the API's change.ts).
const sentences: Record<Step, (demo: string) => { ask: string; line: string; note: string }> = {
  school: () => ({ ask: 'add a field for school name', line: 'Add a field "School Name" to Monthly Students.', note: 'It is empty until someone fills it in.' }),
  rename: () => ({ ask: 'rename Demo to Trial class', line: 'Rename the stage "Demo" to "Trial class".', note: 'The 2 leads in it stay in it.' }),
  stage: (demo) => ({ ask: `add a stage Waiting for parents after ${demo}`, line: `Add a stage "Waiting for parents" to Monthly Students, after "${demo}".`, note: 'It starts empty. No lead moves.' }),
  fee: () => ({ ask: 'remove the fee field', line: 'Remove the field "Fee" from Monthly Students.', note: 'It is only hidden. Undo brings the fees back.' }),
}

type Lead = [name: string, about: string, fee: string]
type Stage = { id: string; name: string; leads: Lead[] }
const stagesOf = (done: Step[]): Stage[] => [
  { id: 'new', name: 'New Lead', leads: [['Ishaan Kulkarni', '9', '₹4,500'], ['Ananya Iyer', '10', '₹2,500']] },
  { id: 'demo', name: demo(done), leads: [['Kabir Shaikh', '10', '₹4,500'], ['Tanvi Deshpande', '8', '₹2,500']] },
  ...(done.includes('stage') ? [{ id: 'wait', name: 'Waiting for parents', leads: [] }] : []),
  { id: 'follow', name: 'Follow Up', leads: [['Sneha Patel', '9', '₹2,500']] },
  { id: 'enrolled', name: 'Enrolled', leads: [['Zoya Khan', '9', '₹4,500']] },
]

const says = {
  start: 'Choose a sentence, or type one of them.',
  asked: 'One change. Nothing is saved yet.',
  saved: 'Saved. Look at the board.',
  undone: 'Undone. The board is as it was before.',
  unknown: 'This example knows only the sentences below. In your own CRM you write your own.',
  all: 'That was the last sentence here. Undo goes back one step at a time.',
}

const plain = (text: string) => text.trim().replace(/\s+/g, ' ').replace(/\.$/, '').toLowerCase()
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function Typing() {
  const live = useLive()
  const box = useRef<HTMLTextAreaElement>(null)
  const answer = useRef<HTMLDivElement>(null)
  const board = useRef<HTMLOListElement>(null)
  const typist = useRef<ReturnType<typeof setInterval>>(undefined)
  const [text, setText] = useState('')
  const [asked, setAsked] = useState<Step>()
  const [done, setDone] = useState<Step[]>([])
  const [said, setSaid] = useState<keyof typeof says>('start')

  // The first sentence types itself when you get here. Whoever touches the example takes over.
  const section = useRef<HTMLElement>(null)
  useEffect(() => {
    const here = section.current!
    const stop = () => {
      watch.disconnect()
      clearInterval(typist.current)
    }
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry!.isIntersecting) return
        watch.disconnect()
        type(sentences.school('Demo').ask, () => {
          // On a phone the board stands under the answer and would jump.
          if (!matchMedia('(min-width: 861px)').matches) return
          setAsked('school')
          setSaid('asked')
        })
      },
      { threshold: 1, rootMargin: '0px 0px -20% 0px' },
    )
    if (!calm()) watch.observe(box.current!)
    const own = { once: true, capture: true }
    here.addEventListener('pointerdown', stop, own)
    here.addEventListener('focusin', stop, own)
    return () => {
      stop()
      here.removeEventListener('pointerdown', stop, own)
      here.removeEventListener('focusin', stop, own)
    }
  }, [])

  function type(ask: string, then: () => void) {
    let typed = 0
    typist.current = setInterval(() => {
      typed += 2
      setText(ask.slice(0, typed))
      if (typed < ask.length) return
      clearInterval(typist.current)
      then()
    }, 56)
  }

  const left = steps.filter((step) => !done.includes(step))
  const sentence = (step: Step) => sentences[step](demo(done))
  const fresh = said === 'saved' ? done.at(-1) : undefined
  const message = says[left.length || said === 'asked' ? said : 'all']
  const proposal = asked && sentence(asked)

  // The button that was pressed goes away, so the focus moves to what came instead of it.
  function say(update: () => void) {
    flushSync(update)
    answer.current!.focus()
  }

  const show = (step: Step) =>
    say(() => {
      setAsked(step)
      setSaid('asked')
    })

  function write(value: string) {
    clearInterval(typist.current)
    setText(value)
    setAsked(undefined)
    setSaid('start')
  }

  function choose(step: Step) {
    const { ask } = sentence(step)
    write(calm() ? ask : '')
    if (calm()) return show(step)
    type(ask, () => show(step))
  }

  function send(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    clearInterval(typist.current)
    if (!text.trim()) return box.current!.focus()
    const step = left.find((one) => plain(sentence(one).ask) === plain(text))
    if (step) return show(step)
    setAsked(undefined)
    setSaid('unknown')
  }

  // It is one sentence, so Enter sends it.
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    event.preventDefault()
    event.currentTarget.form!.requestSubmit()
  }

  // The stages that were there before slide to their new place, so it is clear what is new.
  function change(next: Step[], result: 'saved' | 'undone') {
    const rows = () => [...board.current!.querySelectorAll<HTMLElement>('[data-stage]')]
    const before = new Map(rows().map((row) => [row.dataset.stage, row.offsetTop]))
    say(() => {
      setDone(next)
      setAsked(undefined)
      setText('')
      setSaid(result)
    })
    if (calm()) return
    for (const row of rows()) {
      const moved = (before.get(row.dataset.stage) ?? row.offsetTop) - row.offsetTop
      if (moved) row.animate({ transform: [`translateY(${moved}px)`, 'none'] }, { duration: 500, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
    }
  }

  return (
    <section ref={section} className={`${shared.section} ${css.typing}`} id="typing">
      <div className={shared.wrap}>
        <div className={css.head}>
          <h2 className={painted}>Changed your mind? Type it.</h2>
          <p>Your CRM changes with you. Write what should be different, read the list of changes, and approve it. Until then nothing changes.</p>
        </div>

        <form className={css.box} onSubmit={send} inert={!live}>
          <label htmlFor="change">What should change?</label>
          <textarea
            ref={box}
            id="change"
            rows={1}
            maxLength={200}
            value={text}
            placeholder={left[0] && sentence(left[0]).ask}
            onChange={(event) => write(event.target.value)}
            onKeyDown={onKeyDown}
            autoComplete="off"
            spellCheck={false}
          />
          <button className={shared.btn}>Show the changes</button>
        </form>

        <div className={css.bench}>
          <div className={css.answer} ref={answer} tabIndex={-1} role="group" aria-label="Changes">
            <div className={css.said}>
              <p role="status">{live ? message : 'An example of what you can type:'}</p>
              {!asked && done.length > 0 && (
                <button type="button" className={css.undo} onClick={() => change(done.slice(0, -1), 'undone')}>
                  Undo
                </button>
              )}
            </div>
            {proposal ? (
              <div className={css.proposal}>
                <p>{proposal.line}</p>
                <p>{proposal.note}</p>
                <div>
                  <button type="button" className={shared.btn} onClick={() => change([...done, asked!], 'saved')}>
                    Approve
                  </button>
                  <button type="button" className={css.cancel} onClick={() => say(() => write(''))}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <ul className={css.ready} role="list" aria-label="Sentences to choose from">
                {left.map((step) => (
                  <li key={step}>
                    {live ? (
                      <button type="button" onClick={() => choose(step)}>
                        {sentence(step).ask}
                      </button>
                    ) : (
                      <span>{sentence(step).ask}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className={`${css.board} ${kindClass(0)}`}>
            <h3>
              Monthly Students <span>An example, with made-up leads</span>
            </h3>
            <ol ref={board} role="list">
              {stagesOf(done).map(({ id, name, leads }) => (
                <li key={id} data-stage={id}>
                  <h4>
                    <span key={name} data-fresh={(fresh === 'rename' && id === 'demo') || (fresh === 'stage' && id === 'wait') || undefined}>
                      {name}
                    </span>
                  </h4>
                  {leads.length ? (
                    <ul role="list">
                      {leads.map(([lead, about, fee]) => (
                        <li key={lead}>
                          <b>{lead}</b>
                          <dl>
                            <div>
                              <dt>Class</dt>
                              <dd>{about}</dd>
                            </div>
                            {!done.includes('fee') && (
                              <div>
                                <dt>Fee</dt>
                                <dd>{fee}</dd>
                              </div>
                            )}
                            {done.includes('school') && (
                              <div data-fresh={fresh === 'school' || undefined}>
                                <dt>School Name</dt>
                                <dd>Empty</dd>
                              </div>
                            )}
                          </dl>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>No leads yet</p>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  )
}
