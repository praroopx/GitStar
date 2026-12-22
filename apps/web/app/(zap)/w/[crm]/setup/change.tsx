import { type SubmitEvent, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Blueprint } from '../../../../../../api/src/blueprint'
import type { Proposal } from '../../../../../../api/src/change'
import { send } from '../../../../api'
import shell from '../../../board/shell.module.css'
import { compare } from './compare'
import { Picture } from './picture'
import css from './setup.module.css'
import { examples } from './words'

type Props = {
  id: string
  blueprint: Blueprint
  newest: number
  refresh: () => void
  onStart: () => void
  onSaved: (base: number, version: number) => void
}
// `late`: someone else saved first.
type Problem = { text: string; late?: boolean; cant?: boolean }

// Type what should change, read what that means, approve it. Nothing is saved before that.
export function Change({ id, blueprint, newest, refresh, onStart, onSaved }: Props) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState<'asking' | 'saving'>()
  const [proposal, setProposal] = useState<Proposal>()
  const [problem, setProblem] = useState<Problem>()
  const section = useRef<HTMLElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const answer = useRef<HTMLDivElement>(null)

  // An answer can take a minute. It doesn't pull someone back who is doing something else on the page by then.
  function show(update: () => void) {
    const here = document.activeElement === document.body || section.current!.contains(document.activeElement)
    flushSync(() => {
      setBusy(undefined)
      update()
    })
    if (here) answer.current!.focus()
  }

  async function ask(event: SubmitEvent) {
    event.preventDefault()
    if (busy) return
    if (!text.trim()) return box.current!.focus()
    onStart()
    setProposal(undefined)
    setProblem(undefined)
    setBusy('asking')
    const result = await send<Proposal>('POST', `crm/${id}/changes/draft`, { text })
    show(() => ('data' in result ? setProposal(result.data) : setProblem({ text: result.message, cant: result.status === 422 })))
    // Someone else changed the CRM since this page was opened, and the list is about how it is now.
    if ('data' in result && result.data.base !== newest) refresh()
  }

  async function approve({ base, changes }: Proposal) {
    if (busy) return
    setProblem(undefined)
    setBusy('saving')
    const result = await send<{ version: number }>('POST', `crm/${id}/changes`, { base, changes })
    if ('data' in result) {
      clear('')
      return onSaved(base, result.data.version)
    }
    const late = result.status === 409
    show(() => {
      if (late) setProposal(undefined)
      setProblem({ late, text: late ? 'This CRM changed in the meantime, maybe by a teammate, so nothing was saved. Load it as it is now, and ask again. Your words stay here.' : result.message })
    })
  }

  function clear(words: string) {
    flushSync(() => {
      setText(words)
      setBusy(undefined)
      setProposal(undefined)
      setProblem(undefined)
    })
    box.current!.focus()
  }

  return (
    <section className={css.card} aria-labelledby="change" ref={section}>
      <h2 id="change">What should change?</h2>
      <form onSubmit={ask}>
        <textarea
          ref={box}
          rows={2}
          maxLength={1000}
          aria-labelledby="change"
          aria-describedby="change-hint"
          value={text}
          readOnly={busy !== undefined}
          onChange={(event) => setText(event.target.value)}
        />
        <div className={css.send}>
          <p id="change-hint">You see a list of the changes first. Nothing is saved until you approve it.</p>
          <button className={`${shell.btn} ${proposal || problem?.late ? shell.quiet : ''}`} aria-disabled={busy !== undefined}>
            {busy === 'asking' ? 'Reading' : 'Show the changes'}
          </button>
        </div>
      </form>

      {!busy && !proposal && !problem && (
        <div className={css.starts}>
          <p>For example:</p>
          {examples(blueprint).map((example) => (
            <button key={example} type="button" onClick={() => clear(example)}>
              {example}
            </button>
          ))}
        </div>
      )}

      <div ref={answer} tabIndex={-1} role="group" aria-label="Answer" className={css.answer}>
        <p role="status" className={busy === 'asking' ? css.reading : undefined}>
          {busy === 'asking' && 'Reading what you wrote. This can take a minute.'}
        </p>
        {proposal && (
          <>
            <h3>{proposal.changes.length === 1 ? 'One change' : `${proposal.changes.length} changes`}, not saved yet</h3>
            <ol role="list" className={css.lines}>
              {proposal.lines.map(({ text, note }, i) => (
                <li key={i} style={{ animationDelay: `${Math.min(i, 5) * 70}ms` }}>
                  <p>{text}</p>
                  {note && <p className={css.note}>{note}.</p>}
                </li>
              ))}
            </ol>
            {proposal.leftOver.length > 0 && (
              <div className={css.cant}>
                <h3>What I can’t do</h3>
                <ul role="list">
                  {proposal.leftOver.map((wish, i) => (
                    <li key={i}>{wish}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className={css.kinds}>
              {compare(blueprint, proposal.preview, proposal.changes).map((kind) => (
                <Picture key={kind.id} kind={kind} />
              ))}
            </div>
          </>
        )}
        {problem && (
          <div role="alert" className={problem.cant ? css.cant : css.bad}>
            <p>{problem.text}</p>
          </div>
        )}
        {problem?.late && (
          <button
            type="button"
            className={shell.btn}
            onClick={() => {
              refresh()
              clear(text)
            }}
          >
            Load it as it is now
          </button>
        )}
        {proposal && (
          <div className={css.actions}>
            <button type="button" className={shell.btn} aria-disabled={busy !== undefined} onClick={() => approve(proposal)}>
              {busy === 'saving' ? 'Saving' : 'Approve'}
            </button>
            <button type="button" className={css.text} disabled={busy !== undefined} onClick={() => clear(text)}>
              Don’t change anything
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
