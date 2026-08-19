import { lazy, Suspense, useDeferredValue, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertCircle,
  BarChart3,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  CircleDot,
  Clock3,
  Database,
  ExternalLink,
  FileSearch,
  Filter,
  Info,
  MapPin,
  Menu,
  RotateCcw,
  Search,
  Upload,
  UsersRound,
  X,
  Zap,
} from 'lucide-react'
import { DetailPanel } from './components/DetailPanel'
import { EmptyState } from './components/EmptyState'
import { MetricCard } from './components/MetricCard'
import { StatusBadge } from './components/StatusBadge'
import { UploadDialog } from './components/UploadDialog'
import {
  ALL,
  categoricalCounts,
  dayOfWeekCounts,
  filterRecords,
  initialFilters,
  locationStats,
  monthlySeries,
  uniqueValues,
} from './lib/analytics'
import { buildDataset, loadDefaultDataset, readJsonFile } from './lib/data'
import { formatDate, formatHours, formatMonth, formatTimestamp, labelize, toManilaDateKey } from './lib/format'
import { groupIncidents } from './lib/incidents'
import type { Advisory, DashboardDataset, Filters, IncidentGroup, LocationStat } from './types'

const TrendChart = lazy(() => import('./components/Charts').then((module) => ({ default: module.TrendChart })))
const HoursChart = lazy(() => import('./components/Charts').then((module) => ({ default: module.HoursChart })))
const CauseChart = lazy(() => import('./components/Charts').then((module) => ({ default: module.CauseChart })))
const AttributionChart = lazy(() => import('./components/Charts').then((module) => ({ default: module.AttributionChart })))
const WeekdayChart = lazy(() => import('./components/Charts').then((module) => ({ default: module.WeekdayChart })))
const AttributionNote = lazy(() => import('./components/Charts').then((module) => ({ default: module.AttributionNote })))

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; dataset: DashboardDataset }

function SelectFilter({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: string[]
  onChange: (value: string) => void
}) {
  return (
    <label className="filter-field">
      <span>{label}</span>
      <div className="select-wrap">
        <select value={value} onChange={(event) => onChange(event.target.value)}>
          <option value={ALL}>All</option>
          {options.map((option) => <option key={option} value={option}>{labelize(option)}</option>)}
        </select>
        <ChevronDown size={15} aria-hidden="true" />
      </div>
    </label>
  )
}

function SectionHeading({
  eyebrow,
  title,
  description,
  aside,
}: {
  eyebrow: string
  title: string
  description: string
  aside?: React.ReactNode
}) {
  return (
    <div className="section-heading">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {aside ? <div className="section-aside">{aside}</div> : null}
    </div>
  )
}

function LocationList({
  items,
  onSelect,
  selected,
  emptyText,
}: {
  items: LocationStat[]
  onSelect?: (name: string) => void
  selected?: string
  emptyText: string
}) {
  if (!items.length) return <EmptyState title="No location matches" body={emptyText} />
  const max = Math.max(...items.map((item) => item.posts), 1)
  return (
    <div className="rank-list">
      {items.slice(0, 9).map((item, index) => {
        const content = (
          <>
            <span className="rank-number">{String(index + 1).padStart(2, '0')}</span>
            <span className="rank-main">
              <strong>{item.name}</strong>
              <span className="rank-track"><i style={{ width: `${Math.max((item.posts / max) * 100, 4)}%` }} /></span>
            </span>
            <span className="rank-values"><strong>{item.posts}</strong><small>posts</small></span>
            <span className="rank-values rank-hours"><strong>{item.recordsWithHours ? formatHours(item.hours) : '—'}</strong><small>announced</small></span>
          </>
        )
        return onSelect ? (
          <button key={item.name} className={`rank-row ${selected === item.name ? 'is-selected' : ''}`} onClick={() => onSelect(item.name)}>{content}</button>
        ) : <div key={item.name} className="rank-row">{content}</div>
      })}
    </div>
  )
}

function Spotlight({ title, stats, description }: { title: string; stats: LocationStat | undefined; description: string }) {
  return (
    <article className="spotlight-card">
      <div className="spotlight-title"><MapPin size={18} aria-hidden="true" /><strong>{title}</strong></div>
      <p>{description}</p>
      <div className="spotlight-metrics">
        <div><strong>{stats?.posts ?? 0}</strong><span>matching posts</span></div>
        <div><strong>{stats?.events ?? 0}</strong><span>estimated interruptions</span></div>
        <div><strong>{stats?.recordsWithHours ? formatHours(stats.hours) : 'Not enough data'}</strong><span>announced hours</span></div>
      </div>
    </article>
  )
}

function App() {
  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' })
  const [filters, setFilters] = useState<Filters | null>(null)
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [selectedRecord, setSelectedRecord] = useState<Advisory | null>(null)
  const [explorerMunicipality, setExplorerMunicipality] = useState('Mati City')

  useEffect(() => {
    let active = true
    loadDefaultDataset()
      .then((dataset) => {
        if (!active) return
        setLoadState({ status: 'ready', dataset })
        setFilters(initialFilters(dataset.candidates))
      })
      .catch((error) => {
        if (!active) return
        setLoadState({ status: 'error', message: error instanceof Error ? error.message : 'Dataset unavailable.' })
      })
    return () => { active = false }
  }, [])

  const dataset = loadState.status === 'ready' ? loadState.dataset : null
  const records = dataset?.candidates ?? []
  const targetYear = dataset?.metadata.targetYear?.toString()
  const analysisCutoffDate = toManilaDateKey(dataset?.metadata.generatedAt) ?? toManilaDateKey(new Date().toISOString())
  const analysisCutoffMonth = analysisCutoffDate?.slice(0, 7)

  const options = useMemo(() => ({
    months: [...new Set(records
      .map((record) => (record.advisoryDate ?? record.publicationLocalDate)?.slice(0, 7))
      .filter((value): value is string => Boolean(value))
      .filter((month) => (!targetYear || month.startsWith(targetYear)) && (!analysisCutoffMonth || month <= analysisCutoffMonth)))].sort(),
    municipalities: uniqueValues(records, 'municipalities'),
    barangays: uniqueValues(records, 'barangays'),
    interruptionTypes: uniqueValues(records, 'interruptionType'),
    causeCategories: uniqueValues(records, 'causeCategories'),
    attributedEntities: uniqueValues(records, 'attributedEntity'),
    reviewStatuses: [...new Set([...uniqueValues(records, 'reviewStatus'), ...uniqueValues(records, 'verificationStatus')])].sort(),
  }), [records, targetYear, analysisCutoffMonth])

  const filteredRecords = useMemo(
    () => (filters ? filterRecords(records, filters, deferredSearch) : []),
    [records, filters, deferredSearch],
  )
  const groups = useMemo(() => groupIncidents(filteredRecords), [filteredRecords])
  const groupByPost = useMemo(() => {
    const map = new Map<string, IncidentGroup>()
    groups.forEach((group) => group.records.forEach((record) => map.set(record.sourcePostId, group)))
    return map
  }, [groups])

  const municipalityStats = useMemo(() => locationStats(filteredRecords, 'municipalities'), [filteredRecords])
  const barangayStats = useMemo(() => locationStats(filteredRecords, 'barangays'), [filteredRecords])
  const explorerBarangayRecords = useMemo(
    () => filteredRecords.filter(
      (record) => record.municipalities.length === 1 && record.municipalities[0] === explorerMunicipality,
    ),
    [filteredRecords, explorerMunicipality],
  )
  const explorerBarangayStats = useMemo(
    () => locationStats(explorerBarangayRecords, 'barangays'),
    [explorerBarangayRecords],
  )

  const timeSeriesGroups = useMemo(
    () => groups.filter((group) => {
      const date = group.representative.advisoryDate
      return Boolean(date && (!analysisCutoffDate || date <= analysisCutoffDate))
    }),
    [groups, analysisCutoffDate],
  )
  const trend = useMemo(
    () => monthlySeries(timeSeriesGroups).filter((point) => !targetYear || point.month.startsWith(targetYear)),
    [timeSeriesGroups, targetYear],
  )
  const peakMonth = useMemo(() => {
    if (!trend.length) return null
    return trend.reduce((peak, point) => point.events > peak.events ? point : peak)
  }, [trend])
  const monthlyAverages = useMemo(() => {
    if (!trend.length) return null
    return {
      interruptions: trend.reduce((total, point) => total + point.events, 0) / trend.length,
      announcedHours: trend.reduce((total, point) => total + point.hours, 0) / trend.length,
      months: trend.length,
    }
  }, [trend])

  const causeCounts = useMemo(() => categoricalCounts(filteredRecords, 'causeCategories'), [filteredRecords])
  const attributionCounts = useMemo(() => categoricalCounts(filteredRecords, 'attributedEntity'), [filteredRecords])
  const weekdayCounts = useMemo(() => dayOfWeekCounts(timeSeriesGroups), [timeSeriesGroups])
  const announcedHours = groups.reduce((total, group) => total + (group.announcedDurationHours ?? 0), 0)
  const timedGroups = groups.filter((group) => group.announcedDurationHours != null).length
  const ngcpPosts = filteredRecords.filter((record) => record.attributedEntity === 'NGCP').length
  const restoredPosts = filteredRecords.filter((record) => /RESTOR|RESOLV/.test(record.postType)).length
  const activeFilterCount = filters ? Object.values(filters).filter((value) => value && value !== ALL).length : 0
  const missingDateCount = filteredRecords.filter((record) => !record.advisoryDate).length
  const futureDateCount = filteredRecords.filter(
    (record) => Boolean(record.advisoryDate && analysisCutoffDate && record.advisoryDate > analysisCutoffDate),
  ).length
  const timedTimeSeriesGroups = timeSeriesGroups.filter((group) => group.announcedDurationHours != null).length

  const setFilter = (key: keyof Filters, value: string) => setFilters((current) => current ? { ...current, [key]: value } : current)
  const resetFilters = () => {
    if (!dataset) return
    setFilters(initialFilters(dataset.candidates))
    setSearch('')
  }

  const handleUpload = async (candidateFile: File, rawFile: File | null) => {
    const [candidateInput, rawInput] = await Promise.all([
      readJsonFile(candidateFile),
      rawFile ? readJsonFile(rawFile) : Promise.resolve(null),
    ])
    const nextDataset = buildDataset(candidateInput, rawInput, candidateFile.name)
    if (!nextDataset.candidates.length) throw new Error('No outage-candidate records were found in that file.')
    setLoadState({ status: 'ready', dataset: nextDataset })
    setFilters(initialFilters(nextDataset.candidates))
    setSearch('')
    setSelectedRecord(null)
  }

  if (loadState.status === 'loading') {
    return (
      <main className="loading-screen"><div className="loading-mark"><Zap /></div><h1>Preparing the interruption monitor</h1><p>Loading the local collector dataset…</p></main>
    )
  }

  if (loadState.status === 'error') {
    return (
      <main className="loading-screen"><AlertCircle size={36} /><h1>Default dataset unavailable</h1><p>{loadState.message}</p><button className="button button-primary" onClick={() => setUploadOpen(true)}><Upload size={17} /> Upload JSON instead</button><UploadDialog open={uploadOpen} onClose={() => setUploadOpen(false)} onLoad={handleUpload} /></main>
    )
  }

  if (!filters || !dataset) return null

  const dateRangeLabel = filters.from || filters.to
    ? `${filters.from ? formatDate(filters.from) : 'Earliest'} – ${filters.to ? formatDate(filters.to) : 'Latest'}`
    : 'All available dates'
  const mati = municipalityStats.find((item) => item.name.toLocaleLowerCase() === 'mati city')
  const selectedGroup = selectedRecord ? groupByPost.get(selectedRecord.sourcePostId) ?? null : null

  return (
    <div className="app-shell">
      <header className="hero">
        <nav className="topbar">
          <a href="#overview" className="brand" aria-label="DORECO monitor home">
            <span className="brand-mark"><Zap size={18} fill="currentColor" /></span>
            <span>DORECO Monitor</span>
          </a>
          <div className="topbar-actions">
            <a href="#methodology" className="text-link">Methodology</a>
            <button className="button button-light" onClick={() => setUploadOpen(true)}><Upload size={16} /> Replace data</button>
          </div>
        </nav>
        <div className="hero-grid" id="overview">
          <div className="hero-copy">
            <span className="hero-kicker"><CircleDot size={14} /> Public-interest data explorer</span>
            <h1>DORECO Power<br />Interruption Monitor</h1>
            <p>Explore the frequency, locations, announced duration, and stated causes of power-interruption advisories published on DORECO’s Facebook page.</p>
          </div>
          <div className="dataset-card">
            <div className="dataset-card-head"><Database size={18} /><span>Current dataset</span><i>Local</i></div>
            <strong>{dataset.label}</strong>
            <dl>
              <div><dt>Selected range</dt><dd>{dateRangeLabel}</dd></div>
              <div><dt>Records in view</dt><dd>{filteredRecords.length.toLocaleString('en-PH')} of {records.length.toLocaleString('en-PH')}</dd></div>
              <div><dt>Last collected</dt><dd>{formatTimestamp(dataset.metadata.generatedAt)}</dd></div>
            </dl>
            <p><Info size={14} /> Times are interpreted in Asia/Manila. Uploaded files stay on this device.</p>
          </div>
        </div>
      </header>

      <main className="dashboard-main">
        <section className="filter-panel" aria-label="Dashboard filters">
          <div className="filter-mobile-head">
            <button className="filter-toggle" onClick={() => setFiltersOpen((open) => !open)}><Menu size={17} /> Filters {activeFilterCount ? <span>{activeFilterCount}</span> : null}</button>
            {activeFilterCount ? <button className="reset-link" onClick={resetFilters}><RotateCcw size={14} /> Reset</button> : null}
          </div>
          <div className={`filters ${filtersOpen ? 'filters-open' : ''}`}>
            <label className="filter-field date-filter"><span>From</span><input type="date" value={filters.from} onChange={(event) => setFilter('from', event.target.value)} /></label>
            <label className="filter-field date-filter"><span>To</span><input type="date" value={filters.to} onChange={(event) => setFilter('to', event.target.value)} /></label>
            <SelectFilter label="Month" value={filters.month} options={options.months} onChange={(value) => setFilter('month', value)} />
            <SelectFilter label="Municipality" value={filters.municipality} options={options.municipalities} onChange={(value) => setFilter('municipality', value)} />
            <SelectFilter label="Barangay" value={filters.barangay} options={options.barangays} onChange={(value) => setFilter('barangay', value)} />
            <SelectFilter label="Interruption" value={filters.interruptionType} options={options.interruptionTypes} onChange={(value) => setFilter('interruptionType', value)} />
            <SelectFilter label="Cause" value={filters.causeCategory} options={options.causeCategories} onChange={(value) => setFilter('causeCategory', value)} />
            <SelectFilter label="Attribution" value={filters.attributedEntity} options={options.attributedEntities} onChange={(value) => setFilter('attributedEntity', value)} />
            <SelectFilter label="Review status" value={filters.reviewStatus} options={options.reviewStatuses} onChange={(value) => setFilter('reviewStatus', value)} />
            <button className="reset-button" onClick={resetFilters}><RotateCcw size={15} /> Reset all</button>
          </div>
          {activeFilterCount ? (
            <div className="active-filters"><Filter size={14} /><span>{activeFilterCount} active filter{activeFilterCount === 1 ? '' : 's'}</span>{Object.entries(filters).filter(([, value]) => value && value !== ALL).map(([key, value]) => <button key={key} onClick={() => setFilter(key as keyof Filters, key === 'from' || key === 'to' ? '' : ALL)}>{labelize(key)}: {key === 'month' ? formatMonth(value) : labelize(value)} <X size={12} /></button>)}</div>
          ) : null}
        </section>

        <section className="metrics-grid" aria-label="Summary metrics">
          <MetricCard label="Outage-related posts" value={filteredRecords.length.toLocaleString('en-PH')} note="Candidate Facebook posts, not confirmed unique interruptions." icon={FileSearch} accent="blue" />
          <MetricCard label="Estimated interruptions" value={groups.length.toLocaleString('en-PH')} note="An estimate of distinct interruptions, conservatively grouped by parsed date, locations, and scheduled times. Uncertain posts remain separate." icon={Activity} accent="amber" />
          <MetricCard label="Announced hours" value={timedGroups ? formatHours(announcedHours) : 'Not enough data'} note={`Scheduled or reported hours, not confirmed downtime. ${timedGroups} estimated interruptions include duration data.`} icon={Clock3} accent="teal" />
          <MetricCard label="Municipalities named" value={municipalityStats.length.toString()} note="Distinct municipalities explicitly parsed from matching posts; unknown locations are not treated as unaffected." icon={Building2} accent="blue" />
          <MetricCard label="Barangays named" value={barangayStats.length.toString()} note="Distinct barangays explicitly parsed from matching posts; municipality-wide notices do not populate every barangay." icon={MapPin} accent="teal" />
          <MetricCard label="NGCP-attributed posts" value={ngcpPosts.toString()} note="DORECO’s source-reported attribution only; responsibility has not been independently verified." icon={UsersRound} accent="amber" />
          <MetricCard label="Restoration posts" value={restoredPosts.toString()} note="Posts parsed as restoration or resolved notices. A restoration notice alone does not establish the start time." icon={CheckCircle2} accent="teal" />
        </section>

        <section className="dashboard-section">
          <SectionHeading eyebrow="Change over time" title="Monthly interruption pattern" description="Each bar shows the number of estimated interruptions using parsed advisory dates. Announced hours are kept separate because duration coverage is incomplete." aside={peakMonth ? <div className="comparison-pill"><span>Peak month in this view</span><strong>{formatMonth(peakMonth.month)} · {peakMonth.events} estimated interruptions</strong><em>Highlighted in amber</em></div> : null} />
          <div className="monthly-chart-grid">
            <div className="monthly-chart-block">
              <div className="subchart-heading">
                <div><span>Frequency</span><h3>Estimated interruptions per month</h3></div>
                {monthlyAverages ? <div className="average-callout"><span>Average across {monthlyAverages.months} shown months</span><strong>{monthlyAverages.interruptions.toLocaleString('en-PH', { maximumFractionDigits: 1 })} / month</strong><small>Latest month may be partial</small></div> : null}
              </div>
              <Suspense fallback={<div className="chart-card chart-large"><EmptyState title="Loading chart" body="Preparing the monthly interruption view…" /></div>}>
                <TrendChart trend={trend} targetYear={targetYear} missingDateCount={missingDateCount} futureDateCount={futureDateCount} />
              </Suspense>
            </div>
            <div className="monthly-chart-block">
              <div className="subchart-heading">
                <div><span>Scheduled or reported duration</span><h3>Announced hours per month</h3></div>
                {monthlyAverages ? <div className="average-callout"><span>Known hours across {monthlyAverages.months} shown months</span><strong>{formatHours(monthlyAverages.announcedHours)} / month</strong><small>Based on incomplete duration coverage</small></div> : null}
              </div>
              <Suspense fallback={<div className="chart-card chart-large"><EmptyState title="Loading chart" body="Preparing the announced-hours view…" /></div>}>
                <HoursChart trend={trend} timedGroups={timedTimeSeriesGroups} totalGroups={timeSeriesGroups.length} targetYear={targetYear} futureDateCount={futureDateCount} />
              </Suspense>
            </div>
          </div>
        </section>

        <section className="dashboard-section">
          <SectionHeading eyebrow="Place-based analysis" title="Where advisories point" description="Rankings count explicit mentions in posts. Announced hours are counted once per estimated interruption and are not confirmed actual downtime." />
          <div className="location-grid">
            <div className="panel-card">
              <div className="panel-title"><div><span>Municipalities & cities</span><strong>Ranked by matching posts</strong></div><Building2 size={20} /></div>
              <LocationList items={municipalityStats} selected={explorerMunicipality} onSelect={setExplorerMunicipality} emptyText="Try clearing one or more filters." />
            </div>
            <div className="panel-card">
              <div className="panel-title"><div><span>Barangays in</span><strong>{explorerMunicipality}</strong></div><div className="select-wrap compact"><select aria-label="Municipality for barangay explorer" value={explorerMunicipality} onChange={(event) => setExplorerMunicipality(event.target.value)}>{options.municipalities.map((name) => <option key={name}>{name}</option>)}</select><ChevronDown size={14} /></div></div>
              <LocationList items={explorerBarangayStats} emptyText="No barangay can be conservatively related to this municipality from the current records." />
              <p className="panel-note"><Info size={13} /> Barangays appear here only when the same source record identifies one municipality. No location-specific mapping is assumed.</p>
            </div>
          </div>
          <div className="spotlight-grid">
            <Spotlight title="Mati City" stats={mati} description="How Mati City compares using explicit municipality mentions." />
          </div>
        </section>

        <section className="dashboard-section">
          <SectionHeading eyebrow="Source-reported context" title="Why interruptions were announced" description="Cause and attribution labels reflect parsed wording in DORECO’s posts. They are not independent findings of responsibility." />
          <div className="analysis-grid">
            <div className="panel-card chart-wide attribution-card">
              <div className="panel-title"><div><span>Source-reported attribution</span><strong>Share of matching posts</strong></div><CircleDot size={20} /></div>
              <Suspense fallback={<EmptyState title="Loading chart" body="Preparing attribution counts…" />}><AttributionChart data={attributionCounts} total={filteredRecords.length} /><AttributionNote /></Suspense>
            </div>
            <div className="panel-card chart-medium">
              <div className="panel-title"><div><span>Cause categories</span><strong>Matching posts</strong></div><BarChart3 size={20} /></div>
              <Suspense fallback={<EmptyState title="Loading chart" body="Preparing cause categories…" />}><CauseChart data={causeCounts} /></Suspense>
            </div>
            <div className="panel-card chart-medium">
              <div className="panel-title"><div><span>Day of week</span><strong>Estimated interruptions by advisory date</strong></div><CalendarDays size={20} /></div>
              <Suspense fallback={<EmptyState title="Loading chart" body="Preparing weekday counts…" />}><WeekdayChart data={weekdayCounts} /></Suspense>
            </div>
          </div>
        </section>

        <section className="dashboard-section" id="advisories">
          <SectionHeading eyebrow="Source records" title="Advisories and updates" description="Search parsed fields and original captions. Open a row to inspect the source text, review flags, and conservatively related posts." aside={<div className="search-box"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search locations, causes, captions…" aria-label="Search advisories" />{search ? <button onClick={() => setSearch('')} aria-label="Clear search"><X size={14} /></button> : null}</div>} />
          <div className="table-card">
            {filteredRecords.length ? (
              <>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Date</th><th>Location</th><th>Announced duration</th><th>Type</th><th>Cause</th><th>Attribution</th><th>Review</th><th><span className="sr-only">Source</span></th></tr></thead>
                    <tbody>{filteredRecords.slice(0, 150).map((record) => (
                      <tr key={record.sourcePostId} onClick={() => setSelectedRecord(record)} tabIndex={0} onKeyDown={(event) => (event.key === 'Enter' || event.key === ' ') && setSelectedRecord(record)}>
                        <td><strong>{formatDate(record.advisoryDate)}</strong><small>{record.advisoryDate ? analysisCutoffDate && record.advisoryDate > analysisCutoffDate ? 'Future date — review' : 'Advisory date' : record.publicationLocalDate ? `Published ${formatDate(record.publicationLocalDate)}` : 'Date unavailable'}</small></td>
                        <td><strong>{record.municipalities.join(', ') || 'Unknown municipality'}</strong><small>{record.barangays.join(', ') || 'No barangay parsed'}</small></td>
                        <td><strong>{formatHours(record.reportedDurationHours)}</strong><small>{record.plannedStartTime && record.plannedEndTime ? `${record.plannedStartTime}–${record.plannedEndTime}` : 'Schedule unavailable'}</small></td>
                        <td><StatusBadge value={record.interruptionType} /><small>{labelize(record.postType)}</small></td>
                        <td><strong>{record.statedCause ?? 'Not stated'}</strong><small>{record.causeCategories.map(labelize).join(', ') || 'Unknown category'}</small></td>
                        <td><StatusBadge value={record.attributedEntity} /><small>Source-reported</small></td>
                        <td><StatusBadge value={record.reviewStatus} /><small>{record.reviewFlags.length} flag{record.reviewFlags.length === 1 ? '' : 's'}</small></td>
                        <td>{record.sourceUrl ? <a href={record.sourceUrl} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()} aria-label="Open original Facebook post"><ExternalLink size={16} /></a> : <span className="no-link">—</span>}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
                <div className="table-footer"><span>Showing {Math.min(filteredRecords.length, 150)} of {filteredRecords.length} matching posts</span>{filteredRecords.length > 150 ? <em>Narrow the filters or search to inspect additional rows.</em> : null}</div>
              </>
            ) : <EmptyState title="No advisories match" body="Clear the search or reset filters to see more source records." />}
          </div>
        </section>

        <section className="methodology" id="methodology">
          <div><span className="eyebrow">Read before interpreting</span><h2>Methodology & limitations</h2><p>This monitor summarizes Facebook advisories. It is a transparency aid, not an operational outage log or a finding of responsibility.</p></div>
          <div className="method-grid">
            <article><strong>Posts are not unique interruptions</strong><p>Advisories, updates, cancellations, and restorations can describe one interruption. Estimated interruptions use conservative grouping; ambiguous posts stay separate.</p></article>
            <article><strong>Announced is not actual</strong><p>Hours come from scheduled or reported durations. They are never presented as confirmed customer downtime, and missing hours remain “Not enough data.”</p></article>
            <article><strong>Locations are explicit only</strong><p>A municipality-wide advisory does not mark every barangay affected. Missing location means unknown—not unaffected.</p></article>
            <article><strong>Attribution is source-reported</strong><p>References to NGCP, DORECO, or another entity reflect DORECO’s wording and have not been independently verified.</p></article>
          </div>
          <div className="quality-strip"><AlertCircle size={18} /><p><strong>Dataset quality note:</strong> {records.filter((record) => record.reviewStatus === 'NEEDS_REVIEW').length} of {records.length} candidate posts are marked for review. Review flags and original captions are available from each table row.</p></div>
        </section>
      </main>

      <footer><div className="brand"><span className="brand-mark"><Zap size={16} fill="currentColor" /></span><span>DORECO Monitor</span></div><p>Built for careful, neutral interpretation of public advisories.</p><a href="#overview">Back to overview</a></footer>

      <UploadDialog open={uploadOpen} onClose={() => setUploadOpen(false)} onLoad={handleUpload} />
      <DetailPanel record={selectedRecord} group={selectedGroup} onClose={() => setSelectedRecord(null)} onSelect={setSelectedRecord} />
    </div>
  )
}

export default App
