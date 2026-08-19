import type { LucideIcon } from 'lucide-react'
import { Info } from 'lucide-react'

interface MetricCardProps {
  label: string
  value: string
  note: string
  icon: LucideIcon
  accent?: 'amber' | 'teal' | 'blue'
}

export function MetricCard({ label, value, note, icon: Icon, accent = 'teal' }: MetricCardProps) {
  return (
    <article className={`metric-card metric-${accent}`}>
      <div className="metric-topline">
        <span className="metric-icon"><Icon size={18} aria-hidden="true" /></span>
        <span className="metric-label">{label}</span>
        <span className="tooltip-wrap" tabIndex={0} aria-label={note}>
          <Info size={15} aria-hidden="true" />
          <span className="tooltip-text" role="tooltip">{note}</span>
        </span>
      </div>
      <strong className="metric-value">{value}</strong>
      <p>{note}</p>
    </article>
  )
}
