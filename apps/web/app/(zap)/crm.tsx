'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { flushSync } from 'react-dom'
import type { CrmObject, CrmRecord, Field, Teammate } from '../../../api/src/blueprint'
import { send } from '../api'
import { show } from './format'
import { RecordForm } from './record-form'

const isNumber = (field: Field) => field.type === 'number' || field.type === 'money'

type Props = {
  id: string
  canEdit: boolean
  people: Teammate[]
  objects: CrmObject[]
  object: CrmObject
  board: boolean
  loaded: CrmRecord[]
}

export function Crm({ id, canEdit, people, objects, object, board, loaded }: Props) {
  const router = useRouter()
  const [records, setRecords] = useState(loaded)
  const [open, setOpen] = useState<CrmRecord | 'new'>()
  const [dragging, setDragging] = useState<CrmRecord>()
  const [over, setOver] = useState<string>()
  const [moving, setMoving] = useState<string[]>([])
  const [problem, setProblem] = useState<string>()

  const [title, ...details] = object.fields as [Field, ...Field[]]
  const nameOf = (record: CrmRecord) => show(title, record.data[title.id], people)
  const address = (to: CrmObject, asBoard: boolean) => `/w/${id}?object=${to.id}${asBoard ? '' : '&view=table'}`

  // After the form saved or deleted `form`, show the new records and put the keyboard back where it was.
  function change(form: CrmRecord | 'new', next: (records: CrmRecord[]) => CrmRecord[], focusOn: string) {
    flushSync(() => {
      setRecords(next)
      setOpen((now) => (now === form ? undefined : now))
    })
    document.getElementById(focusOn)?.focus()
    // Drops pages the browser kept, so the Back button doesn't show old records.
    router.refresh()
  }

  async function move(record: CrmRecord, stageId: string) {
    // One move of a card at a time, so a failed one always goes back to the stage that is really saved.
    if (record.stageId === stageId || moving.includes(record.id)) return
    const put = (from: string | null, to: string | null) =>
      setRecords((all) => all.map((r) => (r.id === record.id && r.stageId === from ? { ...r, stageId: to } : r)))
    setProblem(undefined)
    setMoving((ids) => [...ids, record.id])
    put(record.stageId, stageId)
    const result = await send('PATCH', `crm/${id}/records/${record.id}`, { stageId })
    setMoving((ids) => ids.filter((moved) => moved !== record.id))
    if ('data' in result) return router.refresh()
    put(stageId, record.stageId)
    setProblem(`Could not move ${nameOf(record)}. ${result.message}`)
  }

  function endDrag() {
    setDragging(undefined)
    setOver(undefined)
  }

  return (
    <>
      <div className="toolbar">
        <nav aria-label="Record types">
          {objects.map((o) => (
            <Link key={o.id} href={address(o, board || !object.stages.length)} aria-current={o.id === object.id ? 'page' : undefined}>
              {o.plural}
            </Link>
          ))}
        </nav>
        {object.stages.length > 0 && (
          <nav aria-label="View" className="switch">
            <Link href={address(object, true)} aria-current={board ? 'page' : undefined}>
              Board
            </Link>
            <Link href={address(object, false)} aria-current={board ? undefined : 'page'}>
              Table
            </Link>
          </nav>
        )}
        {canEdit ? (
          <button id="add" className="primary" onClick={() => setOpen('new')}>
            Add {object.name.toLowerCase()}
          </button>
        ) : (
          <span className="badge">View only</span>
        )}
      </div>
      {problem && <p role="alert">{problem}</p>}
      {records.length >= 500 && <p>Showing the newest 500.</p>}

      {board ? (
        <div className="board">
          {object.stages.map((stage) => {
            const cards = records.filter((r) => r.stageId === stage.id)
            return (
              <section
                key={stage.id}
                aria-label={stage.name}
                data-over={over === stage.id || undefined}
                onDragOver={(event) => {
                  if (!dragging) return
                  event.preventDefault()
                  setOver(stage.id)
                }}
                onDrop={(event) => {
                  event.preventDefault()
                  if (dragging) move(dragging, stage.id)
                  // The card is redrawn in its new column, so its own dragend never comes.
                  endDrag()
                }}
              >
                <h2>
                  {stage.name} <span>{cards.length}</span>
                </h2>
                {cards.map((record) => (
                  // Not a <button>, because Firefox can't drag those.
                  <div
                    key={record.id}
                    id={record.id}
                    className="card"
                    role="button"
                    tabIndex={0}
                    draggable={canEdit && !moving.includes(record.id)}
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = 'move'
                      event.dataTransfer.setData('text/plain', nameOf(record))
                      setDragging(record)
                    }}
                    onDragEnd={endDrag}
                    onClick={() => setOpen(record)}
                    onKeyDown={(event) => {
                      if (event.key !== 'Enter' && event.key !== ' ') return
                      event.preventDefault()
                      setOpen(record)
                    }}
                  >
                    <strong>{nameOf(record)}</strong>
                    {details
                      .filter((field) => record.data[field.id] !== undefined)
                      .slice(0, 3)
                      .map((field) => (
                        <span key={field.id}>
                          <small>{field.name}</small> {show(field, record.data[field.id], people)}
                        </span>
                      ))}
                  </div>
                ))}
              </section>
            )
          })}
        </div>
      ) : records.length > 0 ? (
        <div className="table" role="region" aria-label={object.plural} tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col">{title.name}</th>
                {object.stages.length > 0 && <th scope="col">Stage</th>}
                {details.map((field) => (
                  <th key={field.id} scope="col" className={isNumber(field) ? 'number' : undefined}>
                    {field.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr key={record.id}>
                  <th scope="row">
                    <button id={record.id} className="link" onClick={() => setOpen(record)}>
                      {nameOf(record)}
                    </button>
                  </th>
                  {object.stages.length > 0 && <td>{object.stages.find((s) => s.id === record.stageId)?.name}</td>}
                  {details.map((field) => (
                    <td key={field.id} className={isNumber(field) ? 'number' : undefined}>
                      {show(field, record.data[field.id], people)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {records.length === 0 && <p className="empty">No {object.plural.toLowerCase()} yet.{canEdit && ' Add the first one.'}</p>}

      {open && (
        <RecordForm
          crm={id}
          canEdit={canEdit}
          people={people}
          object={object}
          record={open === 'new' ? undefined : open}
          onClose={() => setOpen(undefined)}
          onSaved={(saved) =>
            change(open, (all) => (all.some((r) => r.id === saved.id) ? all.map((r) => (r.id === saved.id ? saved : r)) : [saved, ...all]), saved.id)
          }
          onDeleted={(gone) => change(open, (all) => all.filter((r) => r.id !== gone), 'add')}
        />
      )}
    </>
  )
}
