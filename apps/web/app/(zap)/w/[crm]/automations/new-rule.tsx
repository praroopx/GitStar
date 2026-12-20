import { useRouter } from 'next/navigation'
import { type SubmitEvent, useState } from 'react'
import type { Action, Trigger } from '../../../../../../api/src/rule'
import type { CrmObject, Teammate } from '../../../../../../api/src/blueprint'
import { send } from '../../../../api'
import shell from '../../../board/shell.module.css'
import css from './automations.module.css'
import { sentence } from './sentence'

type When = Trigger['type']
type Then = Action['type']
type Props = { id: string; me: string; objects: CrmObject[]; people: Teammate[]; first: boolean }

// Making a rule is filling in a sentence: when this happens, do that.
export function NewRule({ id, me, objects, people, first }: Props) {
  const router = useRouter()
  const [objectId, setObjectId] = useState(objects[0]!.id)
  const [when, setWhen] = useState<When>('created')
  const [stageId, setStageId] = useState('')
  const [count, setCount] = useState('3')
  const [then, setThen] = useState<Then>('email')
  const [userId, setUserId] = useState(me)
  const [fieldId, setFieldId] = useState('')
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const [said, setSaid] = useState('')

  const object = objects.find((o) => o.id === objectId)!
  const persons = object.fields.filter((f) => f.type === 'person')
  // What was chosen for another kind of lead may not exist here.
  const stage = object.stages.some((s) => s.id === stageId) ? stageId : when === 'moved' ? object.stages[0]?.id ?? '' : ''
  const field = persons.some((f) => f.id === fieldId) ? fieldId : (persons[0]?.id ?? '')
  const whenNow = when === 'moved' && !object.stages.length ? 'created' : when
  const thenNow = (then === 'assign' || then === 'emailAssigned') && !persons.length ? 'email' : then

  const trigger: Trigger = whenNow === 'created' ? { type: 'created' } : whenNow === 'moved' ? { type: 'moved', stageId: stage } : { type: 'quiet', days: Number(count), stageId: stage || null }
  const action: Action =
    thenNow === 'assign'
      ? { type: 'assign', fieldId: field, userId }
      : thenNow === 'email'
        ? { type: 'email', userId }
        : thenNow === 'emailAssigned'
          ? { type: 'emailAssigned', fieldId: field }
          : { type: 'call', url: url.trim() }
  const words = sentence({ trigger, action }, object, people)

  async function add(event: SubmitEvent) {
    event.preventDefault()
    setBusy(true)
    setProblem(undefined)
    setSaid('')
    const result = await send('POST', `crm/${id}/automations`, { objectId, trigger, action })
    setBusy(false)
    if ('message' in result) return setProblem(result.message)
    setSaid('Added. It is on from now.')
    router.refresh()
  }

  function start(when: When, then: Then, days = '3') {
    setWhen(when)
    setThen(then)
    setCount(days)
    setSaid('')
    document.getElementById('when')?.focus()
  }

  return (
    <section className={css.new} aria-labelledby="new-rule">
      <h2 id="new-rule">New rule</h2>
      {first && (
        <div className={css.starts}>
          <p>Start with an example:</p>
          <button type="button" onClick={() => start('quiet', 'email')}>
            Remind me of leads that wait for 3 days
          </button>
          <button type="button" onClick={() => start('created', 'email')}>
            Email me each new lead
          </button>
          {persons.length > 0 && (
            <button type="button" onClick={() => start('created', 'assign')}>
              Give each new lead to a teammate
            </button>
          )}
        </div>
      )}
      <form onSubmit={add}>
        {objects.length > 1 && (
          <label>
            For
            <select value={objectId} onChange={(event) => setObjectId(event.target.value)}>
              {objects.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.plural}
                </option>
              ))}
            </select>
          </label>
        )}

        <fieldset>
          <legend>When</legend>
          <select id="when" aria-label="When this happens" value={whenNow} onChange={(event) => setWhen(event.target.value as When)}>
            <option value="created">a new lead comes in</option>
            {object.stages.length > 0 && <option value="moved">a lead moves to a stage</option>}
            <option value="quiet">nobody changes a lead for some days</option>
          </select>
          {whenNow === 'quiet' && (
            <label>
              Days
              <input type="number" inputMode="numeric" min={1} max={365} step={1} required value={count} onChange={(event) => setCount(event.target.value)} />
            </label>
          )}
          {whenNow !== 'created' && object.stages.length > 0 && (
            <label>
              Stage
              <select value={stage} onChange={(event) => setStageId(event.target.value)}>
                {whenNow === 'quiet' && <option value="">Any stage</option>}
                {object.stages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </fieldset>

        <fieldset>
          <legend>Then</legend>
          <select aria-label="Do this" value={thenNow} onChange={(event) => setThen(event.target.value as Then)}>
            <option value="email">email a teammate</option>
            {persons.length > 0 && <option value="emailAssigned">email whoever has the lead</option>}
            {persons.length > 0 && <option value="assign">give it to a teammate</option>}
            <option value="call">send it to a web address</option>
          </select>
          {(thenNow === 'email' || thenNow === 'assign') && (
            <label>
              Who
              <select value={userId} onChange={(event) => setUserId(event.target.value)}>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.id === me && ' (you)'}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(thenNow === 'assign' || thenNow === 'emailAssigned') && persons.length > 1 && (
            <label>
              As
              <select value={field} onChange={(event) => setFieldId(event.target.value)}>
                {persons.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {thenNow === 'call' && (
            <label>
              Web address
              <input type="url" required placeholder="https://" value={url} onChange={(event) => setUrl(event.target.value)} autoComplete="off" />
            </label>
          )}
        </fieldset>

        {/* Not read out with every change, because the fields already say it. */}
        <p className={css.preview}>
          When {words.when}, <strong>{words.then}</strong>.
        </p>
        {hint(whenNow, thenNow) && <p className={css.hint}>{hint(whenNow, thenNow)}</p>}
        <button className={shell.btn} disabled={busy}>
          {busy ? 'Adding' : 'Add this rule'}
        </button>
        <p role="status">{said}</p>
        {problem && (
          <p role="alert" className={css.bad}>
            {problem}
          </p>
        )}
      </form>
    </section>
  )
}

function hint(when: When, then: Then) {
  if (then === 'call') return 'The lead is sent there with its name, phone number and everything else. Only use an address you trust.'
  if (when === 'quiet') return 'The days count from the last change, or from today for leads that are waiting already. Each lead is reported once.'
  if (when === 'created' && then === 'assign') return 'A new lead that already has someone stays with them.'
}
