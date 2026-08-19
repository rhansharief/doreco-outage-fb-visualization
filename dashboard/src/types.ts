export interface DatasetMetadata {
  source?: string
  sourceUrl?: string
  targetYear?: number
  timeZone?: string
  generatedAt?: string
  collectedPostCount?: number
  outageCandidateCount?: number
  limitations?: string[]
}

export interface RawPost {
  id: string
  sourceUrl: string | null
  sourceTimestamp: string | null
  publishedAt: string | null
  message: string
  collectedAt: string | null
}

export interface Advisory {
  sourcePostId: string
  sourceUrl: string | null
  publishedAt: string | null
  sourceTimestamp: string | null
  advisoryDate: string | null
  plannedStartTime: string | null
  plannedEndTime: string | null
  reportedDurationHours: number | null
  postType: string
  interruptionType: string
  municipalities: string[]
  barangays: string[]
  statedCause: string | null
  causeCategories: string[]
  attributedEntity: string
  verificationStatus: string
  reviewStatus: string
  reviewFlags: string[]
  sourceMessage: string
  publicationLocalDate: string | null
}

export interface DashboardDataset {
  metadata: DatasetMetadata
  candidates: Advisory[]
  rawPosts: RawPost[]
  label: string
}

export type GroupConfidence = 'strong' | 'moderate' | 'single-post'

export interface IncidentGroup {
  id: string
  records: Advisory[]
  representative: Advisory
  confidence: GroupConfidence
  announcedDurationHours: number | null
}

export interface Filters {
  from: string
  to: string
  month: string
  municipality: string
  barangay: string
  interruptionType: string
  causeCategory: string
  attributedEntity: string
  reviewStatus: string
}

export interface LocationStat {
  name: string
  posts: number
  events: number
  hours: number
  recordsWithHours: number
}
