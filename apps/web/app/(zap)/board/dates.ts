import type { CrmObject, CrmRecord } from '../../../../api/src/blueprint'

const two = (n: number) => String(n).padStart(2, '0')
export const iso = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`

// Every day a calendar shows for a month, from a Monday to a Sunday.
export function daysOf(year: number, month: number): string[] {
  const before = (new Date(year, month, 1).getDay() + 6) % 7
  const length = new Date(year, month + 1, 0).getDate()
  return Array.from({ length: Math.ceil((before + length) / 7) * 7 }, (_, i) => iso(new Date(year, month, i + 1 - before)))
}

// The leads that have this day in one of their date fields.
export function leadsOn({ fields }: CrmObject, records: CrmRecord[], day: string) {
  const dates = fields.filter((field) => field.type === 'date')
  return records.filter((record) => dates.some(({ id }) => record.data[id] === day))
}

// "Trial Leads" is TL, "Members" is M. Letters of any alphabet.
export const initials = (name: string) => (name.match(/(?<!\p{L}\p{M}*)\p{L}/gu) ?? ['?']).slice(0, 2).join('').toUpperCase()
