'use client'

import { useEffect, useRef, useState } from 'react'
import type { Draft } from '../../../../api/src/blueprint'
import type { DraftSite } from '../../../../api/src/site'
import { send } from '../../api'
import { kindClass } from '../kinds'
import base from './base.module.css'
import { Log, Words } from './building'
import { Preview } from './preview'
import { duration, leftOverForOwner, progress, type Step } from './progress'
import css from './result.module.css'
import { find, findAbout } from './words'

type Kind = Draft['objects'][number]
type Form = NonNullable<DraftSite['sections'][number]['form']> & { heading: string }
type Props = {
  id: string
  description: string
  draft: Draft
  site: DraftSite
  leftOver: string[]
  steps: Step[]
  createdAt: string
  took: number
  saved: boolean
  arrived: boolean // it was finished while the owner was looking
}

export function Result({ id, description, draft, site, leftOver, steps, createdAt, took, saved, arrived }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const heading = useRef<HTMLHeadingElement>(null)
  // The page they were on is gone, so reading starts again at the top.
  useEffect(() => {
    if (!arrived) return
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [arrived])

  // Back from the next page can show this one exactly as it was left.
  useEffect(() => {
    const back = () => setBusy(false)
    window.addEventListener('pageshow', back)
    return () => window.removeEventListener('pageshow', back)
  }, [])

  async function use() {
    setBusy(true)
    setError(undefined)
    const result = await send<{ id: string }>('POST', 'crm', { id, draft, site })
    if ('data' in result) return window.location.assign(`/w/${result.data.id}`)
    setError(result.message)
    setBusy(false)
  }

  const forms = site.sections.flatMap(({ heading, form }): Form[] => (form ? [{ ...form, heading }] : []))
  const work = progress(steps, description)
  // The API refuses to save a website with such a form (toSite in site.ts), so this is said before anyone presses a button.
  const misfit = site.sections.find(({ kind, form }) => {
    const fields = draft.objects.find((o) => o.name === form?.recordType)?.fields
    return kind === 'form' && !form?.fields.every((name) => fields?.some((f) => f.name === name))
  })

  return (
    <div className={css.result}>
      <header className={css.head}>
        <h1 ref={heading} tabIndex={-1}>
          {misfit ? `${site.title} needs another try` : `${site.title} is ready`}
        </h1>
        <p>
          It took {duration(took)}.{' '}
          {misfit
            ? `The form “${misfit.heading}” does not fit the CRM, so this can’t be kept. Say a little more about that form in your description, and build again.`
            : saved
              ? 'You already kept it.'
              : 'Look through it before you keep it.'}
        </p>
      </header>

      {leftOver.length > 0 && (
        <section className={css.left} aria-labelledby="left">
          <div>
            <h2 id="left">Please look at these</h2>
            <p>The checks found {leftOver.length === 1 ? 'something that was' : `${leftOver.length} things that were`} not fixed. If it matters, change your description and build again.</p>
          </div>
          <ul>
            {leftOver.map((problem, i) => {
              const { text, quote } = leftOverForOwner(problem, description)
              return (
                <li key={i}>
                  {text}
                  {quote && (
                    <span>
                      You wrote <q>{quote}</q>
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {!misfit && <Preview id={id} title={site.title} />}

      <section aria-labelledby="lanes">
        <div className={css.say}>
          <h2 id="lanes">{draft.name}</h2>
          <p>
            A form on your website fills a list in your CRM. Each kind of lead has its own colour, everywhere.
            {draft.objects.some((o) => o.samples.length) && ' The lists start with a few made-up leads, so you can see how they work.'}
          </p>
        </div>
        <ol className={css.lanes}>
          {draft.objects.map((kind, i) => (
            <Lane key={kind.name} kind={kind} index={i} forms={forms.filter((f) => f.recordType === kind.name)} description={description} />
          ))}
        </ol>
      </section>

      <section className={css.more} aria-label="How it was made">
        <details>
          <summary>What you wrote</summary>
          <div className={css.wrote}>
            <Words text={description} marks={work.marks} />
          </div>
        </details>
        <details>
          <summary id="log">What it did, {steps.length} steps</summary>
          <Log log={work.log} since={(at) => Date.parse(at) - Date.parse(createdAt)} />
        </details>
      </section>

      {/* Always in view, because this page can be long and nothing is kept until this is pressed. */}
      <div className={css.decide}>
        <div>
          {error ? <p role="alert">{error}</p> : saved ? <p>This is one of your CRMs now.</p> : <p>Nothing is saved yet. Your website stays private until you publish it.</p>}
        </div>
        <a className={misfit ? base.button : `${base.button} ${base.quiet}`} href={`/new?from=${id}`}>
          Change my description
        </a>
        {saved ? (
          <a className={base.button} href={`/w/${id}`}>
            Open your CRM
          </a>
        ) : misfit ? null : (
          <button className={base.button} onClick={use} disabled={busy}>
            {busy ? 'Saving…' : 'Use this'}
          </button>
        )}
      </div>
    </div>
  )
}

// One kind of lead as one band: the owner's words, the form on the website, the list in the CRM.
function Lane({ kind, index, forms, description }: { kind: Kind; index: number; forms: Form[]; description: string }) {
  const range = findAbout(description, kind.plural) ?? findAbout(description, kind.name) ?? forms.map((f) => find(description, f.heading)).find(Boolean)
  return (
    <li className={`${css.lane} ${kindClass(index)}`}>
      {/* No words, no band: then the colour starts at the form. */}
      <div className={css.quote} data-empty={!range || undefined}>
        {range && (
          <>
            <p className={css.label}>You wrote</p>
            <p lang="" dir="auto">
              <q>{description.slice(range.start, range.end)}</q>
            </p>
          </>
        )}
      </div>
      <div className={css.form}>
        <p className={css.label}>On your website</p>
        {forms.length === 0 && <p>No form. You add these leads yourself.</p>}
        {forms.map((form) => (
          <div key={form.heading}>
            <p className={css.name}>{form.heading}</p>
            <p>Asks for {form.fields.join(', ')}</p>
          </div>
        ))}
      </div>
      <div className={css.list}>
        <p className={css.label}>In your CRM</p>
        <h3>{kind.plural}</h3>
        {kind.stages.length > 0 ? (
          <ol aria-label={`Stages of ${kind.plural}`}>
            {kind.stages.map((stage) => (
              <li key={stage}>{stage}</li>
            ))}
          </ol>
        ) : (
          <p>One list, without stages.</p>
        )}
        <Fields names={kind.fields.map((f) => f.name)} />
      </div>
    </li>
  )
}

const FEW = 12
function Fields({ names }: { names: string[] }) {
  if (names.length <= FEW + 2) return <p>You can note: {names.join(', ')}</p>
  return (
    <details>
      <summary>
        You can note: {names.slice(0, FEW).join(', ')}, <u>and {names.length - FEW} more</u>
      </summary>
      <p>{names.slice(FEW).join(', ')}</p>
    </details>
  )
}
