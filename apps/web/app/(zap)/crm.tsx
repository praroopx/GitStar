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
import desk from './desk.module.css'
import { initials, leadsOn } from './board/dates'
import { short, text } from './board/facts'
import type { Folds } from './board/folds'
import { type Carried, glide } from './board/glide'
import { Icon } from './board/icons'
import { Planner } from './board/planner'
import { Table } from './board/table'
import { keepFresh, merge, type Update, useUpdates } from './board/updates'
import { kindClass } from './kinds'
import { RecordForm } from './record-form'

type Props = {
  id: string
  canEdit: boolean
  // Only an owner can change the CRM itself.
  owner?: boolean
  people: Teammate[]
  objects: CrmObject[]
  object: CrmObject
  counts: number[]
  board: boolean
  folds: Folds
  loaded: CrmRecord[]
}

// `at` is where a card was put, as long as Undo can take it back.
type Note = { text: string; undo?: () => void; at?: Pick<CrmRecord, 'id' | 'stageId'>; bad?: boolean }

const LIMIT = 500

export function Crm({ id, canEdit, owner = canEdit, people, objects, object, counts, board, folds, loaded }: Props) {
  const router = useRouter()
  const [records, setRecords] = useState(loaded)
  const [open, setOpen] = useState<CrmRecord | 'new'>()
  const [moving, setMoving] = useState<string[]>([])
  const [note, setNote] = useState<Note>()
  const [picked, setShown] = useState(() => (object.stages.find((s) => loaded.some((r) => r.stageId === s.id)) ?? object.stages[0])?.id ?? '')
  const [day, setDay] = useState<string>()
  const tabs = useRef<HTMLElement>(null)

  // The stage a phone shows can be removed while the page is open.
  const shown = object.stages.some((s) => s.id === picked) ? picked : (object.stages[0]?.id ?? '')
  const kind = objects.indexOf(object)
  const title = object.fields[0]!
  const nameOf = (record: CrmRecord) => text(title, record.data[title.id], people)
  // The calendar can narrow the page to the leads of one day. Without any, that day is over and all come back.
  const ofDay = day ? leadsOn(object, records, day) : []
  const visible = ofDay.length ? ofDay : records
  // Or the filter would come back by itself with the next lead on that day.
  if (day && !ofDay.length) setDay(undefined)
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

  const now = useRef({ records, moving })
  useEffect(() => void (now.current = { records, moving }))
  // Cards that got news while your own move was being saved. That news can be older or newer than the move,
  // so the list is loaded again afterwards, and the card doesn't jump back and forth.
  const unsure = useRef(new Set<string>())
  const recount = useRef<ReturnType<typeof setTimeout>>(undefined)
  // Numbers of other kinds and names of people come with the page. Once a second is enough.
  const refreshSoon = () =>
    void (recount.current ??= setTimeout(() => {
      recount.current = undefined
      router.refresh()
    }, 1000))

  // Someone changed the CRM meanwhile: a lead is in a stage this page has never heard of.
  const unknown = records.find((r) => r.stageId && !object.stages.some((s) => s.id === r.stageId))?.stageId
  useEffect(() => {
    if (unknown) refreshSoon()
  }, [unknown])

  const [current, setCurrent] = useState(false)
  const [fresh] = useState(() =>
    keepFresh(
      async () => {
        const result = await send<CrmRecord[]>('GET', `crm/${id}/records?object=${object.id}`)
        return 'data' in result ? result.data : undefined
      },
      (list) => {
        const { moving, records } = now.current
        const next = list.map((r) => (moving.includes(r.id) && records.find((own) => own.id === r.id)) || r)
        if (JSON.stringify(next) !== JSON.stringify(records)) glide(() => setRecords(next))
        forgetUndo(next)
        setCurrent(true)
      },
    ),
  )
  useEffect(
    () => () => {
      fresh.stop()
      clearTimeout(recount.current)
      recount.current = undefined
    },
    [fresh],
  )

  const connected = useUpdates(id, {
    ready() {
      setCurrent(false)
      fresh.load()
    },
    update(news) {
      if (news.object !== object.id) return refreshSoon()
      fresh.hear(news)
      if (now.current.moving.includes(news.id)) unsure.current.add(news.id)
      else show(news)
    },
    // The server decides what this person may see now.
    refused: () => router.refresh(),
  })
  const live = connected && current

  function show(news: Update) {
    const next = merge(now.current.records, news)
    if (next === now.current.records) return
    const focused = document.activeElement?.id === news.id
    glide(() => setRecords((all) => merge(all, news)))
    // A card in another stage is a new element, so the keyboard would lose its place.
    if (focused) focus(news.id, news.record?.stageId)
    document.querySelector(`[data-card="${news.id}"]`)?.animate([{ outline: '2px solid var(--ink)', outlineOffset: '2px' }, { outline: '2px solid transparent', outlineOffset: '2px' }], { duration: 2000, easing: 'ease-in' })
    forgetUndo(next)
    // Someone who joined after this page was opened has no name here yet.
    const stranger = object.fields.some((f) => f.type === 'person' && news.record?.data[f.id] && !people.some((p) => p.id === news.record!.data[f.id]))
    if (stranger) refreshSoon()
  }

  // Undo must not take back what someone else did since.
  function forgetUndo(all: CrmRecord[]) {
    setNote((note) => (note?.at && all.find((r) => r.id === note.at!.id)?.stageId !== note.at.stageId ? undefined : note))
  }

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
    if (unsure.current.delete(record.id)) fresh.load()
    if ('data' in result) {
      const { id: card, stageId: before } = record
      const undo = () => before && move({ ...record, stageId }, before, { id: card }, true)
      setNote({ text: `${nameOf(record)} is now at ${object.stages.find((s) => s.id === stageId)!.name}.`, undo: undoing ? undefined : undo, at: { id: card, stageId } })
      return router.refresh()
    }
    put(stageId, record.stageId, { id: record.id })
    setNote({ text: `Could not move ${nameOf(record)}. ${result.message}`, bad: true })
    // The stage may have been removed meanwhile.
    router.refresh()
  }

  const empty = `No ${object.plural.toLowerCase()} yet.${canEdit ? ' Add the first one.' : ''}`
  return (
    <div className={`${css.crm} ${kindClass(kind)}`}>
      <div className={css.side}>
        <p className={css.title}>Leads</p>
        <nav aria-label="Kinds of leads" className={css.kinds} ref={tabs}>
          {objects.map((o, i) => (
            <Link
              key={o.id}
              href={address(o, board || !object.stages.length)}
              className={kindClass(i)}
              aria-current={o === object ? 'page' : undefined}
              title={o.plural}
              draggable={false}
            >
              <Letters of={o.plural} />
              <span>{o.plural}</span> <small>{o === object ? total(records.length) : total(counts[i]!)}</small>
              {o === object && <Icon name="right" />}
            </Link>
          ))}
        </nav>
        {owner && (
          <Link href={`/w/${id}/setup`} className={desk.change}>
            Change this CRM
          </Link>
        )}
        <Planner object={object} records={records} day={ofDay.length ? day : undefined} onDay={setDay} />
      </div>

      <div className={css.sheet}>
        <div className={css.bar}>
          <h1>{object.plural}</h1>
          {day && ofDay.length > 0 && (
            <button type="button" className={css.day} onClick={() => setDay(undefined)}>
              Only {short({ ...title, type: 'date' }, day, people)}
              <Icon name="close" />
              <span className={shell.hidden}>Show all days</span>
            </button>
          )}
          <div className={css.tools}>
            {!live && <p className={css.away}>Not live right now. Connecting…</p>}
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
            records={visible}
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
          <Table object={object} records={visible} people={people} onOpen={setOpen} />
        ) : (
          <p className={css.empty}>{empty}</p>
        )}
      </div>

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

// The first letters of a kind of lead. They blink while that kind is loading, for slow connections.
function Letters({ of }: { of: string }) {
  return (
    <i className={css.letters} data-loading={useLinkStatus().pending || undefined} aria-hidden="true">
      {initials(of)}
    </i>
  )
}
