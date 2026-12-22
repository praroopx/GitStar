'use client'

import { type SubmitEvent, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { CrmObject, CrmRecord, Field, Teammate, Value } from '../../../api/src/blueprint'
import { type Problem, send } from '../api'
import shell from './board/shell.module.css'
import { linkFor } from './board/facts'
import { Icon } from './board/icons'
import css from './board/record-form.module.css'

type Props = {
  crm: string
  canEdit: boolean
  people: Teammate[]
  object: CrmObject
  record?: CrmRecord
  onClose: () => void
  onSaved: (record: CrmRecord) => void
  onDeleted: (id: string) => void
}

const inputTypes = { text: 'text', person: 'text', number: 'number', money: 'number', date: 'date', phone: 'tel', email: 'email', checkbox: 'checkbox' } as const

// With many fields, they are put together by what they are about, and the name stays first. The owner's order stays inside each group.
const groups: { name: string; types: Field['type'][] }[] = [
  { name: 'Contact', types: ['phone', 'email'] },
  { name: 'Details', types: ['text', 'choice', 'number', 'person'] },
  { name: 'Dates and money', types: ['date', 'money'] },
  { name: 'Done or not', types: ['checkbox'] },
]

function grouped(fields: Field[]) {
  if (fields.length <= 8) return [{ name: '', fields }]
  return groups
    .map(({ name, types }, group) => ({ name, fields: fields.filter((f, i) => (i === 0 ? group === 0 : types.includes(f.type))) }))
    .filter((g) => g.fields.length > 0)
}

type Input = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement

function read(field: Field, input: Input): Value | null {
  if (field.type === 'checkbox') return (input as HTMLInputElement).checked
  if (input.value.trim() === '') return null
  return field.type === 'number' || field.type === 'money' ? Number(input.value) : input.value
}

export function RecordForm({ crm, canEdit, people, object, record, onClose, onSaved, onDeleted }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const remover = useRef<HTMLButtonElement>(null)
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)
  const [problem, setProblem] = useState<Problem>()
  const title = record ? String(record.data[object.fields[0]!.id]) : `New ${object.name.toLowerCase()}`

  const links = record
    ? object.fields.flatMap((field) => {
        const value = record.data[field.id]
        const href = value === undefined ? undefined : linkFor(field.type, value)
        return href ? [{ field, href, value: String(value) }] : []
      })
    : []

  useEffect(() => {
    dialog.current?.showModal()
    // The browser would start on the phone number, where Enter makes a call. A new record starts with its name.
    dialog.current?.querySelector<HTMLElement>(record ? 'h2' : 'form input')?.focus()
  }, [])

  function fail(problem: Problem, form?: HTMLFormElement) {
    setProblem(problem)
    setBusy(false)
    const first = object.fields.find((field) => problem.fields?.[field.id])
    if (first && form) (form.elements.namedItem(first.id) as HTMLElement).focus()
  }

  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data: Record<string, Value | null> = {}
    const fields: Record<string, string> = {}
    for (const field of object.fields) {
      const input = form.elements.namedItem(field.id) as Input
      // The browser hides half-typed numbers and dates from us, so they would look empty.
      if (input.validity.badInput) fields[field.id] = field.type === 'date' ? 'Enter a real date' : 'Enter a number'
      const value = read(field, input)
      // A new record saves an unticked box as No. An old one that never had an answer keeps having none.
      const before = record?.data[field.id] ?? (record && field.type === 'checkbox' ? false : null)
      if (value !== before) data[field.id] = value
    }
    if (Object.keys(fields).length) return fail({ message: 'Please check the marked fields.', fields }, form)

    const stageId = (form.elements.namedItem('stage') as HTMLSelectElement | null)?.value ?? null
    if (record && stageId === record.stageId && Object.keys(data).length === 0) return dialog.current!.close()
    setBusy(true)
    setProblem(undefined)
    const result = record
      ? await send<CrmRecord>('PATCH', `crm/${crm}/records/${record.id}`, { data, ...(stageId !== record.stageId && { stageId }) })
      : await send<CrmRecord>('POST', `crm/${crm}/records`, { objectId: object.id, stageId, data })
    if ('data' in result) onSaved(result.data)
    else fail(result, form)
  }

  async function remove() {
    setBusy(true)
    const result = await send('DELETE', `crm/${crm}/records/${record!.id}`)
    // 404: someone already deleted it, which is what was wanted.
    if ('data' in result || result.status === 404) onDeleted(record!.id)
    else fail(result)
  }

  return (
    // Esc must not close it while a save is running, or a failure would go unseen.
    // Chrome closes it anyway when Esc is pressed twice, so then it opens again, with everything still in it.
    <dialog
      ref={dialog}
      className={css.sheet}
      onClose={() => (busy ? dialog.current!.showModal() : onClose())}
      onCancel={(event) => busy && event.preventDefault()}
      aria-labelledby="form-title"
    >
      <form onSubmit={save} noValidate>
        <header className={css.head}>
          <h2 id="form-title" tabIndex={-1}>
            {title}
          </h2>
          <button type="button" className={css.close} aria-label="Close" onClick={() => dialog.current!.close()} disabled={busy}>
            <Icon name="close" />
          </button>
          {links.length > 0 && (
            <ul role="list" className={css.links}>
              {links.map(({ field, href, value }) => (
                <li key={field.id}>
                  <a href={href} aria-label={`${field.type === 'phone' ? 'Call' : 'Email'} ${value}`} title={field.name}>
                    <Icon name={field.type === 'phone' ? 'phone' : 'email'} />
                    <span>{value}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </header>
        <fieldset className={css.body} disabled={!canEdit}>
          {object.stages.length > 0 && (
            <label className={css.stage}>
              <span>Stage</span>
              <select name="stage" defaultValue={record?.stageId ?? object.stages[0]!.id}>
                {object.stages.map((stage) => (
                  <option key={stage.id} value={stage.id}>
                    {stage.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {grouped(object.fields).map((group) => (
            <div key={group.name} className={css.group} role={group.name ? 'group' : undefined} aria-label={group.name || undefined}>
              {group.name && <h3 aria-hidden="true">{group.name}</h3>}
              {group.fields.map((field) => (
                <FieldInput key={field.id} field={field} required={field === object.fields[0]} value={record?.data[field.id]} people={people} error={problem?.fields?.[field.id]} />
              ))}
            </div>
          ))}
        </fieldset>
        <footer className={css.foot}>
          {problem && <p role="alert">{problem.message}</p>}
          {/* The keys keep these two rows apart. Otherwise React makes Cancel into "Yes, delete" and never moves the focus. */}
          {sure ? (
            <div key="sure" className={css.sure} role="group" aria-label="Confirm delete">
              <p>Delete {title}? This cannot be undone.</p>
              <button type="button" className={`${shell.btn} ${css.yes}`} onClick={remove} disabled={busy} autoFocus>
                Yes, delete
              </button>
              <button
                type="button"
                className={`${shell.btn} ${shell.quiet}`}
                disabled={busy}
                onClick={() => {
                  flushSync(() => setSure(false))
                  remover.current?.focus()
                }}
              >
                Keep
              </button>
            </div>
          ) : (
            <div key="actions" className={css.actions}>
              {canEdit && (
                <button className={shell.btn} disabled={busy}>
                  {busy ? 'Saving' : 'Save'}
                </button>
              )}
              <button type="button" className={`${shell.btn} ${shell.quiet}`} onClick={() => dialog.current!.close()} disabled={busy}>
                {canEdit ? 'Cancel' : 'Close'}
              </button>
              {canEdit && record && (
                <button type="button" ref={remover} className={css.delete} onClick={() => setSure(true)} disabled={busy}>
                  Delete
                </button>
              )}
            </div>
          )}
        </footer>
      </form>
    </dialog>
  )
}

type FieldProps = { field: Field; required: boolean; value: Value | undefined; people: Teammate[]; error?: string }

function FieldInput({ field, required, value, people, error }: FieldProps) {
  const common = { name: field.id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error ? `error-${field.id}` : undefined }
  // Long text in a one-line box can't be read.
  const long = field.type === 'text' && /.{45}|\n/.test(String(value ?? ''))
  return (
    <div className={css.field} data-wide={field.type === 'text' || undefined}>
      <label className={field.type === 'checkbox' ? css.check : undefined}>
        <span>
          {field.name}
          {field.type === 'money' && ' (₹)'}
          {required && ' (required)'}
        </span>
        {field.type === 'choice' ? (
          <select {...common} defaultValue={String(value ?? '')}>
            <option value="">Not set</option>
            {field.options.map((option) => (
              <option key={option}>{option}</option>
            ))}
            {/* After going back to an older version, its option can be gone. Without this, saving would erase the answer. */}
            {value !== undefined && !field.options.includes(String(value)) && <option value={String(value)}>{String(value)}</option>}
          </select>
        ) : field.type === 'person' ? (
          <select {...common} defaultValue={String(value ?? '')}>
            <option value="">Not set</option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
            {value !== undefined && !people.some((p) => p.id === value) && <option value={String(value)}>Former teammate</option>}
          </select>
        ) : field.type === 'checkbox' ? (
          <input {...common} type="checkbox" defaultChecked={value === true} />
        ) : long ? (
          <textarea {...common} rows={3} defaultValue={String(value)} />
        ) : (
          <input {...common} type={inputTypes[field.type]} step="any" defaultValue={String(value ?? '')} autoComplete="off" />
        )}
      </label>
      {error && (
        <p className={css.error} id={`error-${field.id}`}>
          {error}
        </p>
      )}
    </div>
  )
}
