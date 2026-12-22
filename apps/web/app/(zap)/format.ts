import type { Field, Role, Teammate, Value } from '../../../api/src/blueprint'

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// One fixed format, so the server and every browser print the same text.
export function day(date: string) {
  const [year, month, day] = date.slice(0, 10).split('-')
  return `${Number(day)} ${months[Number(month) - 1]} ${year}`
}

// shortcut: Indian time for everyone. Use the browser's own when there are owners elsewhere.
export function moment(at: string) {
  const india = new Date(Date.parse(at) + 5.5 * 3_600_000).toISOString()
  const hour = Number(india.slice(11, 13))
  return `${day(india).slice(0, -5)}, ${hour % 12 || 12}:${india.slice(14, 16)} ${hour < 12 ? 'am' : 'pm'}`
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
  member: { name: 'Member', can: 'can add, change and delete leads' },
  viewer: { name: 'Viewer', can: 'can look at everything, but not change it' },
}
