'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Run, SavedRule } from '../../../../../../api/src/rule'
import type { CrmObject, Teammate } from '../../../../../../api/src/blueprint'
import { send } from '../../../../api'
// First, so the styles of this page win over it.
import shell from '../../../board/shell.module.css'
import { initials } from '../../../board/dates'
import { moment } from '../../../format'
import css from './automations.module.css'
import { NewRule } from './new-rule'
import { sentence } from './sentence'

type Props = { id: string; me: string; owner: boolean; objects: CrmObject[]; people: Teammate[]; rules: SavedRule[]; runs: Run[] }

export function Automations({ id, me, owner, objects, people, rules, runs }: Props) {
  const router = useRouter()
  const [busy, setBusy] = useState<string>()
  const [sure, setSure] = useState<string>()
  const [problem, setProblem] = useState<string>()
  const title = useRef<HTMLHeadingElement>(null)

  async function change(rule: SavedRule, method: 'PATCH' | 'DELETE', body?: object) {
    if (busy) return
    setBusy(rule.id)
    setProblem(undefined)
    const result = await send(method, `crm/${id}/automations/${rule.id}`, body)
    setBusy(undefined)
    setSure(undefined)
    if ('message' in result) setProblem(result.message)
    // The button that was pressed is gone with the rule.
    if (method === 'DELETE') title.current!.focus()
    router.refresh()
  }

  return (
    <div className={css.page}>
      <header className={css.head}>
        <h1>Automations</h1>
        <p>Rules that work by themselves, day and night, so no lead is forgotten.</p>
      </header>

      <div className={css.lists}>
        <section aria-labelledby="rules">
          <h2 id="rules" ref={title} tabIndex={-1}>{rules.length ? `${rules.length} ${rules.length === 1 ? 'rule' : 'rules'}` : 'Rules'}</h2>
          {problem && (
            <p role="alert" className={css.bad}>
              {problem}
            </p>
          )}
          {rules.length === 0 && <p className={css.empty}>No rules yet.{owner ? ' Make the first one here. It takes a minute.' : ' An owner can make them.'}</p>}
          <ul role="list" className={css.rules}>
            {rules.map((rule) => {
              const object = objects.find((o) => o.id === rule.objectId)
              if (!object) return null
              const { when, then } = sentence(rule, object, people)
              return (
                <li key={rule.id} data-off={!rule.enabled || undefined}>
                  <span className={css.letters} aria-hidden="true">
                    {initials(object.plural)}
                  </span>
                  <div>
                    <p>
                      {object.plural}: when {when}, <strong>{then}</strong>.
                    </p>
                    {rule.problem && rule.enabled && <p className={css.bad}>This rule can’t work now. {rule.problem}</p>}
                  </div>
                  {/* The keys keep the two pairs of buttons apart. Otherwise React makes the switch into "Yes, delete" and never moves the focus. */}
                  {owner ? (
                    sure === rule.id ? (
                      <div key="sure" className={css.sure} role="group" aria-label="Confirm delete">
                        <button type="button" className={css.yes} onClick={() => change(rule, 'DELETE')} disabled={!!busy} autoFocus>
                          Yes, delete
                        </button>
                        <button type="button" className={css.text} onClick={() => {
                            flushSync(() => setSure(undefined))
                            document.getElementById(`delete-${rule.id}`)?.focus()
                          }} disabled={!!busy}>
                          Keep
                        </button>
                      </div>
                    ) : (
                      <div key="actions" className={css.sure}>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={rule.enabled}
                          aria-label={`When ${when}, ${then}`}
                          className={css.switch}
                          aria-busy={busy === rule.id || undefined}
                          onClick={() => change(rule, 'PATCH', { enabled: !rule.enabled })}
                        />
                        <button type="button" id={`delete-${rule.id}`} className={css.text} aria-label={`Delete the rule: when ${when}, ${then}`} onClick={() => setSure(rule.id)} disabled={!!busy}>
                          Delete
                        </button>
                      </div>
                    )
                  ) : (
                    <span className={css.state}>{rule.enabled ? 'On' : 'Off'}</span>
                  )}
                </li>
              )
            })}
          </ul>
        </section>

        <section aria-labelledby="runs">
          <h2 id="runs">What happened</h2>
          {runs.length === 0 ? (
            <p className={css.empty}>Nothing yet. Every time a rule does something, you see it here.</p>
          ) : (
            <ol role="list" className={css.runs}>
              {runs.map((run) => (
                <li key={run.id} data-status={run.status}>
                  <span>
                    {run.name ? <Link href={`/w/${id}?object=${rules.find((r) => r.id === run.ruleId)?.objectId ?? ''}`}>{run.name}</Link> : 'A lead that was deleted'}
                  </span>
                  <span>{run.status === 'waiting' ? `${run.message ?? 'In a moment'}${run.message ? '. Trying again soon.' : ''}` : run.message}</span>
                  <time dateTime={run.at}>{moment(run.at)}</time>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {owner && <NewRule id={id} me={me} objects={objects} people={people} first={rules.length === 0} />}
    </div>
  )
}
