import type { Advisory, DashboardDataset, DatasetMetadata, RawPost } from '../types'

const MANILA_TIME_ZONE = 'Asia/Manila'

const stringOrNull = (value: unknown): string | null => {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

const stringArray = (value: unknown): string[] => {
  const raw = Array.isArray(value) ? value : value == null ? [] : [value]
  return [...new Set(raw.map(stringOrNull).filter((item): item is string => Boolean(item)))]
}

const localDateFromTimestamp = (value: string | null): string | null => {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: MANILA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${map.year}-${map.month}-${map.day}`
}

const durationOrNull = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}

export const normalizeRawPost = (value: unknown): RawPost | null => {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  const id = stringOrNull(record.id)
  if (!id) return null
  return {
    id,
    sourceUrl: stringOrNull(record.sourceUrl),
    sourceTimestamp: stringOrNull(record.sourceTimestamp),
    publishedAt: stringOrNull(record.publishedAt),
    message: stringOrNull(record.message) ?? '',
    collectedAt: stringOrNull(record.collectedAt),
  }
}

export const normalizeAdvisory = (
  value: unknown,
  index = 0,
  rawPost?: RawPost,
): Advisory | null => {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  const sourcePostId = stringOrNull(record.sourcePostId) ?? rawPost?.id ?? `uploaded-${index + 1}`
  const publishedAt = stringOrNull(record.publishedAt) ?? rawPost?.publishedAt ?? null
  return {
    sourcePostId,
    sourceUrl: stringOrNull(record.sourceUrl) ?? rawPost?.sourceUrl ?? null,
    publishedAt,
    sourceTimestamp: stringOrNull(record.sourceTimestamp) ?? rawPost?.sourceTimestamp ?? null,
    advisoryDate: stringOrNull(record.advisoryDate),
    plannedStartTime: stringOrNull(record.plannedStartTime),
    plannedEndTime: stringOrNull(record.plannedEndTime),
    reportedDurationHours: durationOrNull(record.reportedDurationHours),
    postType: stringOrNull(record.postType)?.toUpperCase() ?? 'UNKNOWN',
    interruptionType: stringOrNull(record.interruptionType)?.toUpperCase() ?? 'UNKNOWN',
    municipalities: stringArray(record.municipalities),
    barangays: stringArray(record.barangays),
    statedCause: stringOrNull(record.statedCause),
    causeCategories: stringArray(record.causeCategories).map((item) => item.toUpperCase()),
    attributedEntity: stringOrNull(record.attributedEntity)?.toUpperCase() ?? 'UNKNOWN',
    verificationStatus: stringOrNull(record.verificationStatus)?.toUpperCase() ?? 'UNKNOWN',
    reviewStatus: stringOrNull(record.reviewStatus)?.toUpperCase() ?? 'UNKNOWN',
    reviewFlags: stringArray(record.reviewFlags).map((item) => item.toUpperCase()),
    sourceMessage:
      stringOrNull(record.sourceMessage) ?? rawPost?.message ?? 'Original caption unavailable.',
    publicationLocalDate: localDateFromTimestamp(publishedAt),
  }
}

const objectValue = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}

const candidateRows = (value: unknown): unknown[] => {
  if (Array.isArray(value)) return value
  const root = objectValue(value)
  for (const key of ['candidates', 'records', 'data']) {
    if (Array.isArray(root[key])) return root[key] as unknown[]
  }
  return []
}

const postRows = (value: unknown): unknown[] => {
  if (Array.isArray(value)) return value
  const root = objectValue(value)
  for (const key of ['posts', 'records', 'data']) {
    if (Array.isArray(root[key])) return root[key] as unknown[]
  }
  return []
}

export function buildDataset(
  candidatesInput: unknown,
  rawInput: unknown | null,
  label: string,
): DashboardDataset {
  const rawRoot = objectValue(rawInput)
  const candidateRoot = objectValue(candidatesInput)
  const rawPosts = postRows(rawInput)
    .map(normalizeRawPost)
    .filter((post): post is RawPost => Boolean(post))
  const rawById = new Map(rawPosts.map((post) => [post.id, post]))
  const candidates = candidateRows(candidatesInput)
    .map((row, index) => {
      const record = objectValue(row)
      const id = stringOrNull(record.sourcePostId)
      return normalizeAdvisory(row, index, id ? rawById.get(id) : undefined)
    })
    .filter((record): record is Advisory => Boolean(record))
  const metadata = {
    ...(objectValue(rawRoot.metadata) as DatasetMetadata),
    ...(objectValue(candidateRoot.metadata) as DatasetMetadata),
  }
  return { metadata, candidates, rawPosts, label }
}

export async function loadDefaultDataset(): Promise<DashboardDataset> {
  const [candidateResponse, rawResponse] = await Promise.all([
    fetch('/data/doreco-outage-candidates-2026.json'),
    fetch('/data/doreco-posts-2026.json'),
  ])
  if (!candidateResponse.ok) throw new Error('The default outage-candidates file could not be loaded.')
  const candidatesInput = await candidateResponse.json()
  const rawInput = rawResponse.ok ? await rawResponse.json() : null
  return buildDataset(candidatesInput, rawInput, 'Default 2026 collector dataset')
}

export function readJsonFile(file: File): Promise<unknown> {
  return file.text().then((text) => JSON.parse(text) as unknown)
}
