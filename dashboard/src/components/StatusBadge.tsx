import { labelize } from '../lib/format'

const tone = (value: string) => {
  if (/NGCP|UNPLANNED|NEEDS_REVIEW|UNVERIFIED/.test(value)) return 'badge-amber'
  if (/RESTOR|RESOLVED|VERIFIED/.test(value) && !/UNVERIFIED/.test(value)) return 'badge-green'
  if (/PLANNED|ADVISORY|DORECO/.test(value)) return 'badge-blue'
  return 'badge-neutral'
}

export function StatusBadge({ value }: { value: string }) {
  return <span className={`badge ${tone(value)}`}>{labelize(value)}</span>
}
