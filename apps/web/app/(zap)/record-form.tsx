'use client'

import { type SubmitEvent, useEffect, useRef, useState } from 'react'
import type { CrmObject, CrmRecord, Field, Teammate, Value } from '../../../api/src/blueprint'
import { type Problem, send } from '../api'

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

function read(field: Field, input: HTMLInputElement | HTMLSelectElement): Value | null {
  if (field.type === 'checkbox') return (input as HTMLInputElement).checked
  if (input.value.trim() === '') return null
  return field.type === 'number' || field.type === 'money' ? Number(input.value) : input.value
}

export function RecordForm({ crm, canEdit, people, object, record, onClose, onSaved, onDeleted }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)
  const [problem, setProblem] = useState<Problem>()
  const title = record ? String(record.data[object.fields[0]!.id]) : `New ${object.name.toLowerCase()}`

  useEffect(() => {
    dialog.current?.showModal()
    // The browser starts on Stage, but a new record starts with its name.
    if (!record) dialog.current?.querySelector('input')?.focus()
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
      const input = form.elements.namedItem(field.id) as HTMLInputElement | HTMLSelectElement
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
    <dialog ref={dialog} onClose={onClose} onCancel={(event) => busy && event.preventDefault()} aria-labelledby="form-title">
      <form onSubmit={save} noValidate>
        <h2 id="form-title">{title}</h2>
        <fieldset disabled={!canEdit}>
        {object.stages.length > 0 && (
          <label>
            Stage
            <select name="stage" defaultValue={record?.stageId ?? object.stages[0]!.id}>
              {object.stages.map((stage) => (
                <option key={stage.id} value={stage.id}>
                  {stage.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {object.fields.map((field, index) => {
          const error = problem?.fields?.[field.id]
          const value = record?.data[field.id]
          const common = { name: field.id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error ? `error-${field.id}` : undefined }
          return (
            <div key={field.id}>
              <label className={field.type === 'checkbox' ? 'check' : undefined}>
                <span>
                  {field.name}
                  {index === 0 && ' (required)'}
                </span>
                {field.type === 'choice' ? (
                  <select {...common} defaultValue={String(value ?? '')}>
                    <option value="">Not set</option>
                    {field.options.map((option) => (
                      <option key={option}>{option}</option>
                    ))}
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
                ) : (
                  <input {...common} type={inputTypes[field.type]} step="any" defaultValue={String(value ?? '')} autoComplete="off" />
                )}
              </label>
              {error && (
                <p className="error" id={`error-${field.id}`}>
                  {error}
                </p>
              )}
            </div>
          )
        })}
        </fieldset>
        {problem && <p role="alert">{problem.message}</p>}
        <div className="actions">
          {canEdit && (
            <button className="primary" disabled={busy}>
              Save
            </button>
          )}
          <button type="button" onClick={() => dialog.current!.close()} disabled={busy}>
            {canEdit ? 'Cancel' : 'Close'}
          </button>
          {canEdit && record && !sure && (
            <button type="button" className="danger" onClick={() => setSure(true)} disabled={busy}>
              Delete
            </button>
          )}
        </div>
        {sure && (
          <div className="sure" role="group" aria-label="Confirm delete">
            <p>Delete {title}? This cannot be undone.</p>
            <div className="actions">
              <button type="button" className="danger" onClick={remove} disabled={busy} autoFocus>
                Yes, delete
              </button>
              <button type="button" onClick={() => setSure(false)} disabled={busy}>
                Keep
              </button>
            </div>
          </div>
        )}
      </form>
    </dialog>
  )
}
