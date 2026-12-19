'use client'

import Link, { useLinkStatus } from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import type { CrmObject, CrmRecord, Teammate } from '../../../api/src/blueprint'
import { send } from '../api'
// First, so the styles of the parts below win over it.
import shell from './board/shell.module.css'
import { Board } from './board/board'
import css from './board/crm.module.css'
import { text } from './board/facts'
import type { Folds } from './board/folds'
import { type Carried, glide } from './board/glide'
import { Icon } from './board/icons'
import { Table } from './board/table'
import { kindClass } from './kinds'
import { RecordForm } from './record-form'

type Props = {
  id: string
  canEdit: boolean
  people: Teammate[]
  objects: CrmObject[]
  object: CrmObject
  counts: number[]
  board: boolean
  folds: Folds
  loaded: CrmRecord[]
}

type Note = { text: string; undo?: () => void; bad?: boolean }

const LIMIT = 500

export function Crm({ id, canEdit, people, objects, object, counts, board, folds, loaded }: Props) {
  const router = useRouter()
  const [records, setRecords] = useState(loaded)
  const [open, setOpen] = useState<CrmRecord | 'new'>()
  const [moving, setMoving] = useState<string[]>([])
  const [note, setNote] = useState<Note>()
  const [shown, setShown] = useState(() => (object.stages.find((s) => loaded.some((r) => r.stageId === s.id)) ?? object.stages[0])?.id ?? '')
  const tabs = useRef<HTMLElement>(null)

  const kind = objects.indexOf(object)
  const title = object.fields[0]!
  const nameOf = (record: CrmRecord) => text(title, record.data[title.id], people)
  const address = (to: CrmObject, asBoard: boolean) => `/w/${id}?object=${to.id}${asBoard ? '' : '&view=table'}`

  useEffect(() => {
    // With many kinds of leads, the open one can be outside the row of tabs.
    const tab = tabs.current!.querySelector<HTMLElement>('[aria-current]')!
    if (tab.offsetLeft + tab.offsetWidth > tabs.current!.clientWidth) tabs.current!.scrollTo({ left: tab.offsetLeft - 48 })
  }, [])

  useEffect(() => {
    // Good news goes away by itself. A problem stays until it is read.
    if (!note || note.bad) return
    const timer = setTimeout(() => setNote(undefined), 8000)
    return () => clearTimeout(timer)
  }, [note])

  // After the form saved or deleted `form`, show the new records and put the keyboard back where it was.
  function change(form: CrmRecord | 'new', next: (records: CrmRecord[]) => CrmRecord[], focusOn: string, stageId?: string | null) {
    // An older Undo would overwrite what was just saved.
    setNote(undefined)
    glide(
      () => {
        setRecords(next)
        setOpen((now) => (now === form ? undefined : now))
        // A phone shows one stage, so go to the one this lead is in now.
        if (stageId) setShown(stageId)
      },
      { id: focusOn },
    )
    focus(focusOn, stageId)
    // Drops pages the browser kept, so the Back button doesn't show old records.
    router.refresh()
  }

  // A card in a folded stage, or in a stage a phone doesn't show, can't take the keyboard. Its stage can.
  function focus(wanted: string, stageId?: string | null) {
    const places = [wanted, `stage-${stageId}`, `show-${shown}`, 'add'].map((place) => document.getElementById(place))
    places.find((place) => place?.checkVisibility({ visibilityProperty: true }))?.focus()
  }

  async function move(record: CrmRecord, stageId: string, carried: Carried, undoing = false) {
    // One move of a card at a time, so a failed one always goes back to the stage that is really saved.
    if (record.stageId === stageId || moving.includes(record.id)) return glide(() => {}, carried)
    const put = (from: string | null, to: string | null, card: Carried) =>
      glide(() => setRecords((all) => all.map((r) => (r.id === record.id && r.stageId === from ? { ...r, stageId: to } : r))), card)
    setNote(undefined)
    setMoving((ids) => [...ids, record.id])
    put(record.stageId, stageId, carried)
    if (!carried.box) focus(record.id, stageId)
    const result = await send('PATCH', `crm/${id}/records/${record.id}`, { stageId })
    setMoving((ids) => ids.filter((moved) => moved !== record.id))
    if ('data' in result) {
      const { id: card, stageId: before } = record
      const undo = () => before && move({ ...record, stageId }, before, { id: card }, true)
      setNote({ text: `${nameOf(record)} is now at ${object.stages.find((s) => s.id === stageId)!.name}.`, undo: undoing ? undefined : undo })
      return router.refresh()
    }
    put(stageId, record.stageId, { id: record.id })
    setNote({ text: `Could not move ${nameOf(record)}. ${result.message}`, bad: true })
  }

  const empty = `No ${object.plural.toLowerCase()} yet.${canEdit ? ' Add the first one.' : ''}`
  return (
    <div className={`${css.crm} ${kindClass(kind)}`}>
      <h1 className={shell.hidden}>{object.plural}</h1>
      <div className={css.bar}>
        <nav aria-label="Kinds of leads" className={css.tabs} ref={tabs}>
          {objects.map((o, i) => (
            <Link
              key={o.id}
              href={address(o, board || !object.stages.length)}
              className={kindClass(i)}
              aria-current={o === object ? 'page' : undefined}
              title={o.plural}
              draggable={false}
            >
              <Swatch />
              <span>{o.plural}</span> <small>{o === object ? total(records.length) : total(counts[i]!)}</small>
            </Link>
          ))}
        </nav>
        <div className={css.tools}>
          {records.length >= LIMIT && <p className={css.limit}>Showing the newest {LIMIT}.</p>}
          {object.stages.length > 0 && (
            <nav aria-label="Show as" className={shell.seg}>
              <Link href={address(object, true)} aria-current={board ? 'page' : undefined}>
                Board
              </Link>
              <Link href={address(object, false)} aria-current={board ? undefined : 'page'}>
                Table
              </Link>
            </nav>
          )}
          {canEdit ? (
            <button id="add" type="button" className={shell.btn} onClick={() => setOpen('new')}>
              <Icon name="plus" />
              <span>
                Add <span className={css.what}>{object.name.toLowerCase()}</span>
              </span>
            </button>
          ) : (
            <p className={css.look}>View only</p>
          )}
        </div>
      </div>

      {board ? (
        <Board
          crm={id}
          object={object}
          records={records}
          people={people}
          canEdit={canEdit}
          empty={empty}
          moving={moving}
          folds={folds}
          shown={shown}
          onShow={setShown}
          onOpen={setOpen}
          onMove={move}
        />
      ) : records.length > 0 ? (
        <Table object={object} records={records} people={people} onOpen={setOpen} />
      ) : (
        <p className={css.empty}>{empty}</p>
      )}

      {/* Always in the page, so screen readers hear what appears in it. */}
      <div className={css.notes}>
        <div role="status">
          {note && !note.bad && (
            <div className={css.note}>
              <p>{note.text}</p>
              {note.undo && (
                <button type="button" onClick={note.undo}>
                  Undo
                </button>
              )}
            </div>
          )}
        </div>
        <div role="alert">
          {note?.bad && (
            <div className={css.note} data-bad="">
              <p>{note.text}</p>
              <button type="button" aria-label="Close this message" onClick={() => setNote(undefined)}>
                <Icon name="close" />
              </button>
            </div>
          )}
        </div>
      </div>

      {open && (
        <RecordForm
          crm={id}
          canEdit={canEdit}
          people={people}
          object={object}
          record={open === 'new' ? undefined : open}
          onClose={() => setOpen(undefined)}
          onSaved={(saved) =>
            change(open, (all) => (all.some((r) => r.id === saved.id) ? all.map((r) => (r.id === saved.id ? saved : r)) : [saved, ...all]), saved.id, saved.stageId)
          }
          onDeleted={(gone) => change(open, (all) => all.filter((r) => r.id !== gone), 'add')}
        />
      )}
    </div>
  )
}

const total = (count: number) => (count >= LIMIT ? `${LIMIT}+` : count)

// The kind's colour. It blinks while that kind is loading, for slow connections.
function Swatch() {
  return <i className={css.swatch} data-loading={useLinkStatus().pending || undefined} />
}
