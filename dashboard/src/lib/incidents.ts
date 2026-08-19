import type { Advisory, GroupConfidence, IncidentGroup } from '../types'

const normalizedLocationKey = (record: Advisory) =>
  [...record.municipalities.map((item) => `m:${item}`), ...record.barangays.map((item) => `b:${item}`)]
    .sort()
    .join('|')

const groupingKey = (record: Advisory): { key: string; confidence: GroupConfidence } => {
  const locations = normalizedLocationKey(record)
  if (record.advisoryDate && locations && record.plannedStartTime && record.plannedEndTime) {
    return {
      key: `strong:${record.advisoryDate}:${record.plannedStartTime}:${record.plannedEndTime}:${locations}`,
      confidence: 'strong',
    }
  }
  if (record.advisoryDate && locations) {
    return { key: `moderate:${record.advisoryDate}:${locations}`, confidence: 'moderate' }
  }
  return { key: `post:${record.sourcePostId}`, confidence: 'single-post' }
}

const representativeScore = (record: Advisory) =>
  (record.postType === 'ADVISORY' ? 8 : 0) +
  (record.reportedDurationHours != null ? 4 : 0) +
  (record.statedCause ? 2 : 0) +
  (record.sourceUrl ? 1 : 0)

export function groupIncidents(records: Advisory[]): IncidentGroup[] {
  const buckets = new Map<string, { confidence: GroupConfidence; records: Advisory[] }>()
  for (const record of records) {
    const { key, confidence } = groupingKey(record)
    const current = buckets.get(key)
    if (current) current.records.push(record)
    else buckets.set(key, { confidence, records: [record] })
  }

  return [...buckets.entries()].map(([id, bucket]) => {
    const recordsByQuality = [...bucket.records].sort(
      (a, b) => representativeScore(b) - representativeScore(a),
    )
    const durations = bucket.records
      .map((record) => record.reportedDurationHours)
      .filter((value): value is number => value != null)
    return {
      id,
      records: bucket.records,
      representative: recordsByQuality[0],
      confidence: bucket.records.length === 1 ? 'single-post' : bucket.confidence,
      announcedDurationHours: durations.length ? Math.max(...durations) : null,
    }
  })
}
