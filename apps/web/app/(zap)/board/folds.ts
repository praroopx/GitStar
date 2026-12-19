// Which stages this person folded or opened on the board. A cookie, not localStorage, so the server already draws
// the board the right way and nothing jumps. It is kept for one CRM and holds only the start of each stage id, to stay small.
export type Folds = Record<string, boolean>

const key = (stageId: string) => stageId.slice(0, 8)

export const foldsCookie = 'stages'
export const readFolds = (text = ''): Folds => Object.fromEntries([...text.matchAll(/([0-9a-f]{8})([01])/g)].map(([, id, folded]) => [id, folded === '1']))
export const writeFolds = (folds: Folds) => Object.entries(folds).map(([id, folded]) => `${id}${folded ? 1 : 0}`).join('.')
export const withFold = (folds: Folds, stageId: string, folded: boolean): Folds => ({ ...folds, [key(stageId)]: folded })

// Without a choice, an empty stage folds when there are many, because four fit beside the calendar. The first one stays open, because new leads start there.
export const isFolded = (folds: Folds, stages: { id: string }[], index: number, empty: boolean) =>
  folds[key(stages[index]!.id)] ?? (empty && index > 0 && stages.length > 4)
