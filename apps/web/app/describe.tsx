'use client'

import { type SubmitEvent, useState } from 'react'
import type { Draft } from '../../api/src/blueprint'
import { send } from './api'
import { SignOut } from './sign-out'

const examples = {
  'Coaching class': 'I run a coaching class. Parents enquire, take a demo class, then pay monthly.',
  Salon: 'I run a beauty salon with 3 stylists. People book on WhatsApp and many do not show up.',
  'Flat sales': 'I sell flats. Buyers visit the site, negotiate, then take a home loan.',
}

export function Describe({ person }: { person: string }) {
  const [description, setDescription] = useState('')
  const [draft, setDraft] = useState<Draft>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  async function design(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(undefined)
    const result = await send<Draft>('POST', 'crm/draft', { description })
    if ('data' in result) setDraft(result.data)
    else setError(result.message)
    setBusy(false)
  }

  async function accept() {
    setBusy(true)
    setError(undefined)
    const result = await send('POST', 'crm', { draft })
    // 409: it was already saved, for example in another tab. Show that one.
    if ('data' in result || result.status === 409) return window.location.assign('/')
    setError(result.message)
    setBusy(false)
  }

  return (
    <div className="narrow wide">
      <header className="top">
        <span>{person}</span>
        <SignOut />
      </header>
      {draft ? (
        <>
          <h1>{draft.name}</h1>
          <p>Here is the CRM I would make for you. It starts with a few made-up records, so you can see how it works.</p>
          {draft.objects.map((object) => (
            <section className="design" key={object.name}>
              <h2>{object.plural}</h2>
              {object.stages.length > 0 && (
                <ol aria-label="Stages">
                  {object.stages.map((stage) => (
                    <li key={stage}>{stage}</li>
                  ))}
                </ol>
              )}
              <p>{object.fields.map((field) => field.name).join(', ')}</p>
            </section>
          ))}
          {error && <p role="alert">{error}</p>}
          <div className="actions">
            <button className="primary" onClick={accept} disabled={busy}>
              {busy ? 'Saving…' : 'Use this'}
            </button>
            <button onClick={() => setDraft(undefined)} disabled={busy}>
              Change description
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={design}>
          <h1>
            <label htmlFor="description">What does your business do?</label>
          </h1>
          <textarea
            id="description"
            aria-describedby="hint"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={5}
            maxLength={2000}
            required
            readOnly={busy}
          />
          <p id="hint">Say who your customers are, and what happens from the first message to the last. An AI reads this, so leave out real names and phone numbers.</p>
          <div className="examples">
            <span>Try:</span>
            {Object.entries(examples).map(([name, text]) => (
              <button key={name} type="button" onClick={() => setDescription(text)} disabled={busy}>
                {name}
              </button>
            ))}
          </div>
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            {busy ? 'Designing…' : 'Design my CRM'}
          </button>
          <p role="status">{busy && 'Designing your CRM. Usually a few seconds, up to 90 when busy.'}</p>
        </form>
      )}
    </div>
  )
}
