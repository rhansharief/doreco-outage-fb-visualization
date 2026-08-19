import { describe, expect, it } from 'vitest'
import { filterRecords, locationStats, monthlySeries } from '../src/lib/analytics'
import { groupIncidents } from '../src/lib/incidents'
import type { Advisory, Filters } from '../src/types'

const advisory = (overrides: Partial<Advisory> = {}): Advisory => ({
  sourcePostId: 'post-1',
  sourceUrl: null,
  publishedAt: '2026-01-01T00:00:00.000Z',
  sourceTimestamp: null,
  advisoryDate: '2026-01-02',
  plannedStartTime: '08:00',
  plannedEndTime: '10:00',
  reportedDurationHours: 2,
  postType: 'ADVISORY',
  interruptionType: 'PLANNED',
  municipalities: ['Mati City'],
  barangays: ['Central'],
  statedCause: 'Maintenance',
  causeCategories: ['SCHEDULED_MAINTENANCE'],
  attributedEntity: 'DORECO',
  verificationStatus: 'SOURCE_REPORTED_UNVERIFIED',
  reviewStatus: 'NEEDS_REVIEW',
  reviewFlags: [],
  sourceMessage: 'Scheduled interruption in Central.',
  publicationLocalDate: '2026-01-01',
  ...overrides,
})

const allFilters: Filters = {
  from: '',
  to: '',
  month: 'ALL',
  municipality: 'ALL',
  barangay: 'ALL',
  interruptionType: 'ALL',
  causeCategory: 'ALL',
  attributedEntity: 'ALL',
  reviewStatus: 'ALL',
}

describe('incident grouping', () => {
  it('groups records only when date, explicit locations, and times align', () => {
    const records = [
      advisory(),
      advisory({ sourcePostId: 'post-2', postType: 'UPDATE', reportedDurationHours: null }),
      advisory({ sourcePostId: 'post-3', plannedStartTime: '13:00', plannedEndTime: '14:00' }),
    ]
    const groups = groupIncidents(records)
    expect(groups).toHaveLength(2)
    expect(groups.find((group) => group.records.length === 2)?.announcedDurationHours).toBe(2)
  })

  it('keeps records without enough grouping evidence separate', () => {
    const records = [
      advisory({ sourcePostId: 'post-1', advisoryDate: null, municipalities: [], barangays: [] }),
      advisory({ sourcePostId: 'post-2', advisoryDate: null, municipalities: [], barangays: [] }),
    ]
    expect(groupIncidents(records)).toHaveLength(2)
  })
})

describe('aggregations', () => {
  it('counts announced hours once per estimated interruption', () => {
    const groups = groupIncidents([
      advisory(),
      advisory({ sourcePostId: 'post-2', postType: 'UPDATE', reportedDurationHours: 2 }),
    ])
    expect(monthlySeries(groups)).toEqual([
      { month: '2026-01', events: 1, hours: 2, timedEvents: 1 },
    ])
  })

  it('does not infer barangays from a municipality-wide record', () => {
    const records = [advisory({ barangays: [] })]
    expect(locationStats(records, 'barangays')).toEqual([])
    expect(locationStats(records, 'municipalities')[0].posts).toBe(1)
  })

  it('applies location, type, and search filters together', () => {
    const records = [
      advisory(),
      advisory({ sourcePostId: 'post-2', municipalities: ['Baganga'], barangays: ['Zaragosa'], interruptionType: 'UNPLANNED', statedCause: 'Tree obstruction', sourceMessage: 'Tree obstruction' }),
    ]
    const filters = { ...allFilters, municipality: 'Baganga', interruptionType: 'UNPLANNED' }
    expect(filterRecords(records, filters, 'tree')).toHaveLength(1)
    expect(filterRecords(records, filters, 'weather')).toHaveLength(0)
  })
})
