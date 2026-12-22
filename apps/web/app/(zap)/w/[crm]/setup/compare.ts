import type { Blueprint, CrmObject } from '../../../../../../api/src/blueprint'
import type { Change } from '../../../../../../api/src/change'

// `more` stands for that many names that stay as they are.
export type Row = { id: string; name: string; mark?: string } | { id: string; more: number }
export type Side = { plural: string; stages: Row[]; fields: Row[] }
// Without `before` the list is new, without `after` it goes away.
export type Kind = { id: string; before?: Side; after?: Side }

type Item = { id: string; name: string; options?: string[] }
const SOME = 6

// A small picture of each list that changes: only the names that change, and the ones next to them.
export function compare(before: Blueprint, after: Blueprint, changes: Change[]): Kind[] {
  const moved = new Set(changes.flatMap((change) => (change.type === 'moveStage' ? [change.stageId] : [])))
  const gone = before.objects.filter((old) => !after.objects.some((o) => o.id === old.id))
  return [
    ...after.objects.flatMap((now): Kind[] => {
      const old = before.objects.find((o) => o.id === now.id)
      if (!old) return [{ id: now.id, after: whole(now) }]
      const stages = rows(old.stages, now.stages, moved)
      const fields = rows(old.fields, now.fields, moved)
      if (old.plural === now.plural && !stages[1].length && !fields[1].length) return []
      return [{ id: now.id, before: { plural: old.plural, stages: stages[0], fields: fields[0] }, after: { plural: now.plural, stages: stages[1], fields: fields[1] } }]
    }),
    ...gone.map((old) => ({ id: old.id, before: whole(old) })),
  ]
}

function whole({ plural, stages, fields }: CrmObject): Side {
  const some = (all: Item[]) => fold(all, (one) => all.indexOf(one) < SOME)
  return { plural, stages: some(stages), fields: some(fields) }
}

function rows(before: Item[], after: Item[], moved: Set<string>): [Row[], Row[]] {
  const marks = new Map<string, string>()
  for (const old of before) if (!after.some((one) => one.id === old.id)) marks.set(old.id, 'Goes away')
  for (const now of after) {
    const old = before.find((one) => one.id === now.id)
    const options = (now.options?.length ?? 0) - (old?.options?.length ?? 0)
    if (!old) marks.set(now.id, 'Added')
    else if (old.name !== now.name) marks.set(now.id, 'Renamed')
    else if (moved.has(now.id)) marks.set(now.id, 'Moved')
    else if (options > 0) marks.set(now.id, options === 1 ? '1 more option' : `${options} more options`)
  }
  if (!marks.size) return [[], []]
  const near = new Set(marks.keys())
  for (const all of [before, after])
    all.forEach((one, i) => {
      if (marks.has(one.id)) for (const next of [all[i - 1], all[i + 1]]) if (next) near.add(next.id)
    })
  const side = (all: Item[], mark: (id: string) => string | undefined) => fold(all, (one) => near.has(one.id), mark)
  return [side(before, (id) => (marks.get(id) === 'Goes away' ? 'Goes away' : undefined)), side(after, (id) => marks.get(id))]
}

function fold(all: Item[], keep: (one: Item) => boolean, mark: (id: string) => string | undefined = () => undefined): Row[] {
  const out: Row[] = []
  all.forEach((one, i) => {
    const last = out.at(-1)
    // A gap of one says its name, which takes no more room.
    const alone = [all[i - 1], all[i + 1]].every((next) => !next || keep(next))
    if (keep(one) || alone) out.push({ id: one.id, name: one.name, mark: mark(one.id) })
    else if (last && 'more' in last) last.more++
    else out.push({ id: `more-${one.id}`, more: 1 })
  })
  return out
}
