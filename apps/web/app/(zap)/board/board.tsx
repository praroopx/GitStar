'use client'

import { type KeyboardEvent, memo, type MouseEvent, useEffect, useRef, useState } from 'react'
import type { CrmObject, CrmRecord, Teammate } from '../../../../api/src/blueprint'
import css from './board.module.css'
import { useDrag } from './drag'
import { factsOf, linkFor, short, text, withName } from './facts'
import { type Folds, foldsCookie, isFolded, withFold, writeFolds } from './folds'
import { type Carried, glide } from './glide'
import { Icon } from './icons'
import { MoveMenu } from './move-menu'

type Props = {
  crm: string
  object: CrmObject
  records: CrmRecord[]
  people: Teammate[]
  canEdit: boolean
  empty: string
  moving: string[]
  folds: Folds
  // On a phone one stage is seen at a time. This is the one.
  shown: string
  onShow: (stageId: string) => void
  onOpen: (record: CrmRecord) => void
  onMove: (record: CrmRecord, stageId: string, carried: Carried) => void
}

export function Board({ crm, object, records, people, canEdit, empty, moving, folds: saved, shown, onShow, onOpen, onMove }: Props) {
  const { stages } = object
  const [folds, setFolds] = useState(saved)
  // Stages that had nothing when the page opened. Only those fold by themselves, so a stage never closes while you work in it.
  const [quiet] = useState(() => new Set(stages.filter((s) => !records.some((r) => r.stageId === s.id)).map((s) => s.id)))
  const [choosing, setChoosing] = useState<{ record: CrmRecord; from: DOMRect }>()
  const board = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const picker = useRef<HTMLDivElement>(null)
  const find = (id?: string) => records.find((r) => r.id === id)
  const { lifted, over, press } = useDrag(board, layer, (card, stageId) => {
    // Someone may have deleted it while it was in the air.
    const record = find(card.id)
    if (record) onMove(record, stageId, card)
  })

  const columns = stages.map((stage, index) => {
    const cards = records.filter((r) => r.stageId === stage.id)
    return { ...stage, cards, folded: isFolded(folds, stages, index, cards.length === 0 && quiet.has(stage.id)) }
  })

  useEffect(() => {
    const chosen = picker.current?.querySelector<HTMLElement>('[aria-pressed="true"]')
    // Only sideways: scrollIntoView would move the page too.
    if (chosen) picker.current!.scrollTo({ left: chosen.offsetLeft - 48 })
  }, [shown])

  function fold(stageId: string, folded: boolean) {
    const next = withFold(folds, stageId, folded)
    glide(() => setFolds(next))
    document.cookie = `${foldsCookie}=${writeFolds(next)}; path=/w/${crm}; max-age=31536000; samesite=lax`
  }

  const cardOf = (event: MouseEvent | KeyboardEvent) => (event.target as HTMLElement).closest<HTMLElement>('[data-card]')

  function click(event: MouseEvent) {
    const record = find(cardOf(event)?.dataset.card)
    const target = event.target as HTMLElement
    if (!record || target.closest('a')) return
    const move = target.closest('[data-move]')
    if (move) setChoosing({ record, from: move.getBoundingClientRect() })
    else onOpen(record)
  }

  // Arrow keys go from card to card, because Tab is slow with hundreds of them.
  function keys(event: KeyboardEvent) {
    const card = cardOf(event)
    const step = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[event.key]
    if (!card || !step) return
    const lanes = columns.filter((c) => !c.folded && c.cards.length > 0)
    const id = card.dataset.card
    const lane = lanes.findIndex((c) => c.cards.some((r) => r.id === id))
    const row = lanes[lane]?.cards.findIndex((r) => r.id === id) ?? 0
    const to = lanes[lane + step[0]!]?.cards
    const next = step[0] ? to?.[Math.min(row, to.length - 1)] : to?.[row + step[1]!]
    event.preventDefault()
    if (next) document.getElementById(next.id)?.focus()
  }

  return (
    <>
      <div className={css.picker} role="group" aria-label="Show one stage" ref={picker}>
        {columns.map((stage) => (
          <button key={stage.id} id={`show-${stage.id}`} type="button" aria-pressed={stage.id === shown} onClick={() => onShow(stage.id)}>
            <span>{stage.name}</span> <small>{stage.cards.length}</small>
          </button>
        ))}
      </div>
      <div
        className={css.board}
        ref={board}
        data-dragging={lifted ? '' : undefined}
        style={{ gridTemplateColumns: columns.map((c) => (c.folded ? '2.875rem' : 'minmax(10.75rem, 1fr)')).join(' ') }}
        onClick={click}
        onKeyDown={keys}
        onPointerDown={(event) => {
          const card = cardOf(event)
          if (canEdit && card && !card.ariaBusy && !(event.target as HTMLElement).closest('[data-move]')) press(event, card)
        }}
      >
        {columns.map((stage, index) => (
          <section
            key={stage.id}
            aria-labelledby={`stage-${stage.id}`}
            data-stage={stage.id}
            data-folded={stage.folded || undefined}
            data-shown={stage.id === shown || undefined}
            data-over={over === stage.id || undefined}
          >
            <h2>
              <button
                id={`stage-${stage.id}`}
                type="button"
                title={`${stage.folded ? 'Open' : 'Fold'} ${stage.name}`}
                aria-expanded={!stage.folded}
                onClick={() => fold(stage.id, !stage.folded)}
              >
                <span>{stage.name}</span> <small>{stage.cards.length}</small>
                {!stage.folded && <Icon name="fold" />}
              </button>
            </h2>
            {!stage.folded && (
              // The role stays because Safari forgets lists that have no bullets.
              <ul role="list">
                {stage.cards.map((record) => (
                  <Card key={record.id} record={record} object={object} people={people} canEdit={canEdit} busy={moving.includes(record.id)} lifted={lifted === record.id} />
                ))}
                {records.length === 0 && index === 0 && <li className={`${css.none} ${css.first}`}>{empty}</li>}
                {stage.cards.length === 0 && (records.length > 0 || stage.id === shown) && index + records.length > 0 && <li className={css.none}>Nothing here now.</li>}
              </ul>
            )}
          </section>
        ))}
      </div>
      <div ref={layer} className={css.layer} aria-hidden="true" inert />
      {choosing && (
        <MoveMenu
          name={text(object.fields[0]!, choosing.record.data[object.fields[0]!.id], people)}
          stages={stages}
          current={choosing.record.stageId}
          from={choosing.from}
          onPick={(stageId) => onMove(find(choosing.record.id) ?? choosing.record, stageId, { id: choosing.record.id })}
          onClose={() => setChoosing(undefined)}
        />
      )}
    </>
  )
}

type CardProps = { record: CrmRecord; object: CrmObject; people: Teammate[]; canEdit: boolean; busy: boolean; lifted: boolean }

// Clicks and presses are heard by the board, so with 500 cards only the ones that change are drawn again.
const Card = memo(function Card({ record, object, people, canEdit, busy, lifted }: CardProps) {
  const { about, contact, labelled, ticked } = factsOf(object, record.data)
  const value = (field: (typeof about)[number]) => short(field, record.data[field.id], people)
  const name = value(object.fields[0]!)
  const link = contact && linkFor(contact.type, record.data[contact.id])
  return (
    <li className={css.card} data-card={record.id} data-lifted={lifted || undefined} aria-busy={busy || undefined}>
      <button id={record.id} type="button" className={css.open}>
        {name}
      </button>
      {about.length > 0 && <p className={css.about}>{about.map((field) => withName(field, value(field))).join(', ')}</p>}
      {labelled.map((field) => (
        <p key={field.id}>
          <span>{field.name}</span> {value(field)}
        </p>
      ))}
      {ticked.length > 0 && <p>{ticked.map((field) => field.name).join(', ')}</p>}
      {contact && (
        <p className={css.contact}>
          {link ? (
            <a href={link} draggable={false}>
              <Icon name={contact.type === 'phone' ? 'phone' : 'email'} />
              <span>{value(contact)}</span>
            </a>
          ) : (
            value(contact)
          )}
        </p>
      )}
      {canEdit && (
        <button type="button" data-move="" className={css.move} title="Move to another stage" aria-label={`Move ${name}`} disabled={busy}>
          <Icon name="move" />
          <span>Move</span>
        </button>
      )}
    </li>
  )
})
