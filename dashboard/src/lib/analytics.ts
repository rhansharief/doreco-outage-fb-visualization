import type { Advisory, Filters, IncidentGroup, LocationStat } from '../types'
import { groupIncidents } from './incidents'

export const ALL = 'ALL'

export const recordDate = (record: Advisory) => record.advisoryDate ?? record.publicationLocalDate

export function filterRecords(records: Advisory[], filters: Filters, search = ''): Advisory[] {
  const query = search.trim().toLocaleLowerCase()
  return records.filter((record) => {
    const date = recordDate(record)
    if (filters.from && (!date || date < filters.from)) return false
    if (filters.to && (!date || date > filters.to)) return false
    if (filters.month !== ALL && (!date || !date.startsWith(filters.month))) return false
    if (filters.municipality !== ALL && !record.municipalities.includes(filters.municipality)) return false
    if (filters.barangay !== ALL && !record.barangays.includes(filters.barangay)) return false
    if (filters.interruptionType !== ALL && record.interruptionType !== filters.interruptionType) return false
    if (filters.causeCategory !== ALL && !record.causeCategories.includes(filters.causeCategory)) return false
    if (filters.attributedEntity !== ALL && record.attributedEntity !== filters.attributedEntity) return false
    if (filters.reviewStatus !== ALL && record.reviewStatus !== filters.reviewStatus && record.verificationStatus !== filters.reviewStatus) return false
    if (query) {
      const haystack = [
        record.sourceMessage,
        record.statedCause,
        ...record.municipalities,
        ...record.barangays,
        ...record.causeCategories,
        record.attributedEntity,
      ]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase()
      if (!haystack.includes(query)) return false
    }
    return true
  })
}

export const uniqueValues = (records: Advisory[], field: keyof Advisory): string[] => {
  const values = new Set<string>()
  for (const record of records) {
    const value = record[field]
    if (Array.isArray(value)) value.forEach((item) => typeof item === 'string' && values.add(item))
    else if (typeof value === 'string' && value) values.add(value)
  }
  return [...values].sort((a, b) => a.localeCompare(b))
}

export function getDateExtent(records: Advisory[]): { from: string; to: string } {
  const dates = records.map(recordDate).filter((value): value is string => Boolean(value)).sort()
  return { from: dates[0] ?? '', to: dates.at(-1) ?? '' }
}

export function monthlySeries(groups: IncidentGroup[]) {
  const months = new Map<string, { month: string; events: number; hours: number; timedEvents: number }>()
  for (const group of groups) {
    const date = recordDate(group.representative)
    if (!date) continue
    const month = date.slice(0, 7)
    const current = months.get(month) ?? { month, events: 0, hours: 0, timedEvents: 0 }
    current.events += 1
    if (group.announcedDurationHours != null) {
      current.hours += group.announcedDurationHours
      current.timedEvents += 1
    }
    months.set(month, current)
  }
  return [...months.values()].sort((a, b) => a.month.localeCompare(b.month))
}

export function locationStats(records: Advisory[], field: 'municipalities' | 'barangays'): LocationStat[] {
  const groups = groupIncidents(records)
  const names = uniqueValues(records, field)
  return names
    .map((name) => {
      const posts = records.filter((record) => record[field].includes(name)).length
      const relatedGroups = groups.filter((group) =>
        group.records.some((record) => record[field].includes(name)),
      )
      return {
        name,
        posts,
        events: relatedGroups.length,
        hours: relatedGroups.reduce(
          (total, group) => total + (group.announcedDurationHours ?? 0),
          0,
        ),
        recordsWithHours: relatedGroups.filter((group) => group.announcedDurationHours != null).length,
      }
    })
    .sort((a, b) => b.posts - a.posts || a.name.localeCompare(b.name))
}

export function categoricalCounts(records: Advisory[], field: 'causeCategories' | 'attributedEntity') {
  const counts = new Map<string, number>()
  for (const record of records) {
    const values = Array.isArray(record[field]) ? record[field] : [record[field]]
    values.forEach((value) => counts.set(value, (counts.get(value) ?? 0) + 1))
  }
  return [...counts.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
}

export function dayOfWeekCounts(groups: IncidentGroup[]) {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const counts = days.map((day) => ({ day, events: 0 }))
  for (const group of groups) {
    const date = group.representative.advisoryDate
    if (!date) continue
    const [year, month, day] = date.split('-').map(Number)
    const index = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
    counts[index].events += 1
  }
  return counts
}

export function initialFilters(records: Advisory[]): Filters {
  void records
  return {
    from: '',
    to: '',
    month: ALL,
    municipality: ALL,
    barangay: ALL,
    interruptionType: ALL,
    causeCategory: ALL,
    attributedEntity: ALL,
    reviewStatus: ALL,
  }
}
