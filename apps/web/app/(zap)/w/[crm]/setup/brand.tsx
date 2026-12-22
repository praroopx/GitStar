import Link from 'next/link'
import { type ChangeEvent, type SubmitEvent, useRef, useState } from 'react'
import { type Problem, send } from '../../../../api'
import shell from '../../../board/shell.module.css'
import { shrink } from './logo'
import css from './setup.module.css'

type Said = { text: string; bad?: boolean }

const Say = ({ said }: { said?: Said }) => (
  <>
    <p role="status">{!said?.bad && said?.text}</p>
    {said?.bad && (
      <p role="alert" className={css.bad}>
        {said.text}
      </p>
    )}
  </>
)

export function Brand({ id, name, logo, refresh }: { id: string; name: string; logo: string | null; refresh: () => void }) {
  const [busy, setBusy] = useState(false)
  const [named, setNamed] = useState<Said>()
  const [drawn, setDrawn] = useState<Said>()
  const file = useRef<HTMLInputElement>(null)
  const choose = useRef<HTMLButtonElement>(null)

  async function rename(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    const result = await send('PATCH', `crm/${id}`, Object.fromEntries(new FormData(event.currentTarget)))
    setBusy(false)
    setNamed('data' in result ? { text: 'Name saved.' } : { text: result.message, bad: true })
    refresh()
  }

  async function pick({ currentTarget }: ChangeEvent<HTMLInputElement>) {
    const picked = currentTarget.files?.[0]
    // So the same file can be chosen again after a mistake.
    currentTarget.value = ''
    if (!picked || busy) return
    setBusy(true)
    setDrawn(undefined)
    const small = await shrink(picked).catch(() => undefined)
    const problem = small ? await upload(id, small) : { message: 'This file is not a picture we can read. Use a PNG or JPEG.' }
    setBusy(false)
    setDrawn(problem ? { text: problem.message, bad: true } : { text: 'Logo saved.' })
    refresh()
  }

  async function remove() {
    if (busy) return
    setBusy(true)
    const result = await send('DELETE', `crm/${id}/logo`)
    setBusy(false)
    setDrawn('data' in result ? { text: 'Logo removed.' } : { text: result.message, bad: true })
    // The button that was pressed goes away with the logo.
    choose.current!.focus()
    refresh()
  }

  return (
    <section className={css.card} aria-labelledby="brand">
      <h2 id="brand">Name and logo</h2>
      <form onSubmit={rename}>
        <label htmlFor="crm-name">Name</label>
        <div className={css.field}>
          <input id="crm-name" name="name" key={name} defaultValue={name} required maxLength={60} autoComplete="off" onChange={() => setNamed(undefined)} />
          <button className={`${shell.btn} ${shell.quiet}`} aria-label="Save the name" aria-disabled={busy}>
            Save
          </button>
        </div>
        <Say said={named} />
      </form>
      <div className={css.logo}>
        <div className={css.frame}>{logo ? <img key={logo} src={logo} alt="Your logo" /> : <p>No logo yet</p>}</div>
        <p>Your team sees it here, visitors on your website, and people you invite.</p>
        <div className={css.actions}>
          <button type="button" ref={choose} className={`${shell.btn} ${shell.quiet}`} aria-disabled={busy} onClick={() => busy || file.current!.click()}>
            {logo ? 'Change the logo' : 'Choose a picture'}
          </button>
          {logo && (
            <button type="button" className={css.text} aria-disabled={busy} onClick={remove}>
              Remove
            </button>
          )}
        </div>
        <input ref={file} type="file" accept="image/*" hidden onChange={pick} />
        <Say said={drawn} />
      </div>
    </section>
  )
}

// send() only knows JSON, and this is the picture itself.
async function upload(id: string, body: Blob): Promise<Problem | undefined> {
  try {
    const response = await fetch(`/api/crm/${id}/logo`, { method: 'PUT', body })
    if (response.ok) return
    const answer = await response.json().catch(() => undefined)
    return { message: answer?.message ?? 'Something went wrong. Please try again.' }
  } catch {
    return { message: 'Could not reach the server. Please try again.' }
  }
}

export function SaveTemplate({ id, name }: { id: string; name: string }) {
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<Said>()

  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    const result = await send('POST', `crm/${id}/template`, Object.fromEntries(new FormData(event.currentTarget)))
    setBusy(false)
    setSaid('data' in result ? { text: 'Template saved.' } : { text: result.message, bad: true })
  }

  return (
    <section className={css.card} aria-labelledby="template">
      <h2 id="template">Save as a template</h2>
      <p>A copy of the lists, fields, stages and website, without any leads. Only you can use it, to start a <Link href="/new">new CRM</Link>.</p>
      <form onSubmit={save}>
        <label htmlFor="template-name">Name of the template</label>
        <div className={css.field}>
          <input id="template-name" name="name" key={name} defaultValue={name} required maxLength={60} autoComplete="off" onChange={() => setSaid(undefined)} />
          <button className={`${shell.btn} ${shell.quiet}`} aria-label="Save the template" aria-disabled={busy}>
            Save
          </button>
        </div>
        <Say said={said} />
      </form>
    </section>
  )
}
