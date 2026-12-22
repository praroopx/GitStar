'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { send } from '../../../../api'
import { BRAND } from '../../../../brand'
// First, so the styles of this page win over it.
import shell from '../../../board/shell.module.css'
import { kindClass } from '../../../kinds'
import css from './site.module.css'

type Form = { id: string; heading: string; kind: number; makes: string; objectId: string; stage?: string; asks: string[] }

type Props = {
  id: string
  title: string
  owner: boolean
  published: boolean
  offline: boolean // we took it offline, not the owner
  contact?: string
  address: string
  forms: Form[]
  without: string[]
}

const screens = { laptop: { name: 'Laptop', width: 1280 }, phone: { name: 'Phone', width: 390 } }
type Screen = keyof typeof screens

export function Website({ id, title, owner, published, offline, contact, address, forms, without }: Props) {
  const router = useRouter()
  const [isPublished, setPublic] = useState(published)
  const isPublic = isPublished && !offline
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState('')
  const [problem, setProblem] = useState<string>()
  const button = useRef<HTMLButtonElement>(null)

  async function publish(next: boolean) {
    setBusy(true)
    setProblem(undefined)
    setSaid('')
    const result = await send('PATCH', `crm/${id}/site`, { published: next })
    flushSync(() => {
      setBusy(false)
      setSure(false)
      if ('data' in result) {
        setPublic(next)
        setSaid(next ? 'Published. Anyone with the address can see it now.' : 'Offline. The address shows nothing about you now.')
      } else setProblem(result.message)
    })
    button.current?.focus()
    router.refresh()
  }

  function ask() {
    setSaid('')
    setProblem(undefined)
    setSure(true)
  }

  async function copy() {
    const done = await navigator.clipboard.writeText(address).then(() => true, () => false)
    setSaid(done ? 'Address copied.' : 'Could not copy. Press and hold the address to copy it.')
  }

  return (
    <div className={css.site}>
      <div className={css.about}>
        <h1>{title}</h1>
        <section className={css.state} aria-label="Who can see it">
          <h2>{offline ? 'We took this website offline' : isPublic ? 'Your website is public' : sure ? 'Publish your website?' : 'Your website is not published'}</h2>
          {offline ? (
            <>
              <p>The people who run {BRAND} looked at it and decided this. Its address and its forms no longer work.</p>
              <p>Your CRM and your leads are still yours, and work as before. Until this is solved, you can’t publish this website or another one.</p>
              {contact ? (
                <>
                  <p>Is it a mistake, or did you fix it? Write to us:</p>
                  <a className={css.address} href={`mailto:${contact}?subject=${encodeURIComponent(`My website ${address.split('/').pop()}`)}`}>
                    {contact}
                  </a>
                </>
              ) : (
                <p>There is no contact address here yet. Ask the person who gave you the link to {BRAND}.</p>
              )}
            </>
          ) : isPublic ? (
            <>
              <p>Anyone with this address can see it.</p>
              <a className={css.address} href={address} target="_blank" rel="noreferrer">
                {address.replace(/^https?:\/\//, '')}
              </a>
              <div className={css.actions}>
                <button type="button" ref={button} className={shell.btn} onClick={copy}>
                  Copy address
                </button>
                <a className={`${shell.btn} ${shell.quiet}`} href={address} target="_blank" rel="noreferrer">
                  Open
                </a>
                {owner && (
                  <button type="button" className={css.offline} onClick={() => publish(false)} disabled={busy}>
                    Take offline
                  </button>
                )}
              </div>
            </>
          ) : sure ? (
            <div role="group" aria-label="Confirm publishing">
              <p>Anyone with the address can then see it, so read it first. You can take it offline again at any time.</p>
              <div className={css.actions}>
                <button type="button" className={shell.btn} onClick={() => publish(true)} disabled={busy} autoFocus>
                  Yes, publish it
                </button>
                <button
                  type="button"
                  className={`${shell.btn} ${shell.quiet}`}
                  disabled={busy}
                  onClick={() => {
                    flushSync(() => setSure(false))
                    button.current?.focus()
                  }}
                >
                  Not yet
                </button>
              </div>
            </div>
          ) : (
            <>
              <p>Only people in this CRM can see it, on this page.{!owner && ' An owner can publish it.'}</p>
              {owner && (
                <div className={css.actions}>
                  <button type="button" ref={button} className={shell.btn} onClick={ask}>
                    Publish
                  </button>
                </div>
              )}
            </>
          )}
          <p role="status">{said}</p>
          {problem && <p role="alert">{problem}</p>}
        </section>

        {/* Hatched while the website waits, solid cards once its forms can bring leads in. */}
        <section className={css.forms} aria-labelledby="forms" data-live={isPublic || undefined}>
          <h2 id="forms">{forms.length === 1 ? 'Where its form goes' : 'Where its forms go'}</h2>
          {forms.length > 0 ? (
            <ul role="list">
              {forms.map((form) => (
                <li key={form.id} className={kindClass(form.kind)}>
                  <h3>{form.heading}</h3>
                  <p className={css.asks}>Asks for {list(form.asks)}.</p>
                  <p className={css.makes}>
                    <span>Goes to</span>{' '}
                    <Link href={`/w/${id}?object=${form.objectId}`}>
                      {form.makes}
                      {form.stage && `, ${form.stage}`}
                    </Link>
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p>This website has no form, so it does not bring in leads by itself.</p>
          )}
          {forms.length > 0 && without.length > 0 && <p className={css.without}>No form for {list(without)}. Add those yourself.</p>}
        </section>
      </div>
      <Preview id={id} title={title} heading={offline ? 'What visitors saw' : 'What visitors see'} />
    </div>
  )
}

const list = (names: string[]) => new Intl.ListFormat('en', { type: 'conjunction' }).format(names)

// The real website in a frame as wide as a laptop or a phone, made smaller to fit the space there is.
function Preview({ id, title, heading }: { id: string; title: string; heading: string }) {
  const [screen, setScreen] = useState<Screen>('laptop')
  const [space, setSpace] = useState<number>()
  const desk = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (desk.current!.clientWidth < 600) setScreen('phone')
    const watch = new ResizeObserver(([entry]) => setSpace(entry!.contentRect.width))
    watch.observe(desk.current!)
    return () => watch.disconnect()
  }, [])

  const { width } = screens[screen]
  const scale = space ? Math.min(1, space / width) : 1
  return (
    <section className={css.preview} aria-labelledby="preview">
      <div className={css.bar}>
        <h2 id="preview">{heading}</h2>
        <div className={shell.seg} role="group" aria-label="Show it on a">
          {(Object.keys(screens) as Screen[]).map((name) => (
            <button key={name} type="button" aria-pressed={screen === name} onClick={() => setScreen(name)}>
              {screens[name].name}
            </button>
          ))}
        </div>
      </div>
      <div className={css.desk} ref={desk}>
        <div className={css.screen} data-screen={screen} style={{ width: width * scale }}>
          <iframe src={`/site-preview/${id}`} title={`Preview of ${title}`} style={{ width, height: `${100 / scale}%`, transform: `scale(${scale})` }} />
        </div>
      </div>
    </section>
  )
}

export function NoWebsite({ id }: { id: string }) {
  return (
    <div className={css.missing}>
      <h1>This CRM has no website</h1>
      <p>A website is made together with a CRM, from the description of your business. This CRM was made without one.</p>
      <p>To get a website, describe your business again. That makes a new CRM, and this one stays as it is.</p>
      <div className={css.actions}>
        <Link className={shell.btn} href="/new">
          Describe your business
        </Link>
        <Link className={`${shell.btn} ${shell.quiet}`} href={`/w/${id}`}>
          Back to your leads
        </Link>
      </div>
    </div>
  )
}
