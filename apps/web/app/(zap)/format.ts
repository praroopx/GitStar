import type { Field, Role, Teammate, Value } from '../../../api/src/blueprint'

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// One fixed format, so the server and every browser print the same text.
export function day(date: string) {
  const [year, month, day] = date.slice(0, 10).split('-')
  return `${Number(day)} ${months[Number(month) - 1]} ${year}`
}

export function show(field: Field, value: Value | undefined, people: Teammate[]): string {
  if (value === undefined) return ''
  if (field.type === 'checkbox') return value ? 'Yes' : 'No'
  if (field.type === 'person') return people.find((p) => p.id === value)?.name ?? 'Former teammate'
  if (typeof value === 'number') return value.toLocaleString('en-IN')
  return field.type === 'date' ? day(String(value)) : String(value)
}

export const roles: Record<Role, { name: string; can: string }> = {
  owner: { name: 'Owner', can: 'can do everything, and manage the team' },
  member: { name: 'Member', can: 'can add, change and delete records' },
  viewer: { name: 'Viewer', can: 'can only look' },
}
