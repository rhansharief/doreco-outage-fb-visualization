export const labelize = (value: string) =>
  value
    .toLocaleLowerCase()
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (letter) => letter.toLocaleUpperCase())

export const formatHours = (value: number | null) => {
  if (value == null) return 'Not enough data'
  return `${new Intl.NumberFormat('en-PH', { maximumFractionDigits: 1 }).format(value)} h`
}

export const formatDate = (value: string | null) => {
  if (!value) return 'Unknown date'
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return value
  const [, year, month, day] = match
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))))
}

export const formatTimestamp = (value: string | null | undefined) => {
  if (!value) return 'Unavailable'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export const toManilaDateKey = (value: string | null | undefined): string | null => {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${values.year}-${values.month}-${values.day}`
}

export const formatMonth = (value: string) => {
  const [year, month] = value.split('-').map(Number)
  return new Intl.DateTimeFormat('en-PH', { month: 'short', year: 'numeric' }).format(
    new Date(Date.UTC(year, month - 1, 1)),
  )
}
