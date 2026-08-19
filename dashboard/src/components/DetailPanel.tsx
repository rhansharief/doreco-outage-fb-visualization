import { ExternalLink, Link2, X } from 'lucide-react'
import type { Advisory, IncidentGroup } from '../types'
import { formatDate, formatHours, formatTimestamp, labelize } from '../lib/format'
import { StatusBadge } from './StatusBadge'

interface DetailPanelProps {
  record: Advisory | null
  group: IncidentGroup | null
  onClose: () => void
  onSelect: (record: Advisory) => void
}

const Field = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="detail-field"><dt>{label}</dt><dd>{value || 'Unknown'}</dd></div>
)

export function DetailPanel({ record, group, onClose, onSelect }: DetailPanelProps) {
  if (!record) return null
  return (
    <div className="drawer-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <aside className="detail-drawer" aria-label="Advisory details">
        <div className="drawer-header">
          <div>
            <span className="eyebrow">Source record</span>
            <h2>{formatDate(record.advisoryDate)}</h2>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close details"><X /></button>
        </div>
        <div className="badge-row">
          <StatusBadge value={record.postType} />
          <StatusBadge value={record.interruptionType} />
          <StatusBadge value={record.reviewStatus} />
        </div>
        <section className="drawer-section">
          <h3>Parsed fields</h3>
          <dl className="detail-grid">
            <Field label="Advisory date" value={formatDate(record.advisoryDate)} />
            <Field label="Published (PHT)" value={formatTimestamp(record.publishedAt)} />
            <Field label="Scheduled time" value={record.plannedStartTime && record.plannedEndTime ? `${record.plannedStartTime}–${record.plannedEndTime}` : 'Not enough data'} />
            <Field label="Announced duration" value={formatHours(record.reportedDurationHours)} />
            <Field label="Municipalities" value={record.municipalities.join(', ') || 'Unknown location'} />
            <Field label="Barangays" value={record.barangays.join(', ') || 'Unknown location'} />
            <Field label="Cause category" value={record.causeCategories.map(labelize).join(', ') || 'Unknown'} />
            <Field label="Source-reported attribution" value={labelize(record.attributedEntity)} />
            <Field label="Verification" value={labelize(record.verificationStatus)} />
            <Field label="Grouping confidence" value={group ? labelize(group.confidence) : 'Single post'} />
          </dl>
        </section>
        <section className="drawer-section">
          <h3>Stated cause</h3>
          <p>{record.statedCause ?? 'No stated cause was parsed from this post.'}</p>
        </section>
        <section className="drawer-section">
          <h3>Original post caption</h3>
          <p className="source-caption">{record.sourceMessage}</p>
        </section>
        <section className="drawer-section">
          <h3>Review flags</h3>
          {record.reviewFlags.length ? (
            <div className="flag-list">{record.reviewFlags.map((flag) => <span key={flag}>{labelize(flag)}</span>)}</div>
          ) : <p>No parser review flags.</p>}
        </section>
        <section className="drawer-section">
          <div className="section-inline-heading">
            <h3>Related records</h3>
            <span>{group?.records.length ?? 1}</span>
          </div>
          <p className="fine-print">Related records are grouped conservatively by date, explicit locations, and scheduled times when available.</p>
          {group && group.records.length > 1 ? group.records.map((related) => (
            <button key={related.sourcePostId} className="related-record" onClick={() => onSelect(related)}>
              <Link2 size={15} aria-hidden="true" />
              <span><strong>{labelize(related.postType)}</strong><small>{formatTimestamp(related.publishedAt)}</small></span>
            </button>
          )) : <p className="fine-print">No other post met the grouping criteria.</p>}
        </section>
        {record.sourceUrl ? (
          <a className="button button-primary drawer-link" href={record.sourceUrl} target="_blank" rel="noreferrer">
            View original Facebook post <ExternalLink size={16} aria-hidden="true" />
          </a>
        ) : <p className="source-unavailable">Original source link unavailable.</p>}
      </aside>
    </div>
  )
}
