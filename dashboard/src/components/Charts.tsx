import { AlertCircle, Info } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatMonth, labelize } from '../lib/format'
import { EmptyState } from './EmptyState'

const CHART_COLORS = ['#167b72', '#e3a72f', '#2d6574', '#8d6e63', '#6e7e64', '#b75c48']
const TOOLTIP_STYLE = {
  borderRadius: '10px',
  border: '1px solid #dce4e1',
  boxShadow: '0 12px 30px rgba(16, 42, 50, 0.12)',
  fontSize: '12px',
}

export function TrendChart({ trend, targetYear, missingDateCount, futureDateCount }: { trend: Array<{ month: string; events: number; hours: number; timedEvents: number }>; targetYear?: string; missingDateCount: number; futureDateCount: number }) {
  const peak = trend.length ? Math.max(...trend.map((point) => point.events)) : 0
  return (
    <div className="chart-card chart-large">
      {trend.length ? (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={trend} margin={{ top: 18, right: 18, left: 4, bottom: 4 }}>
            <CartesianGrid vertical={false} stroke="#e8ecea" />
            <XAxis dataKey="month" tickFormatter={formatMonth} tickLine={false} axisLine={false} tick={{ fill: '#667975', fontSize: 12 }} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#667975', fontSize: 12 }} />
            <Tooltip contentStyle={TOOLTIP_STYLE} labelFormatter={(label) => formatMonth(String(label))} formatter={(value) => [value, 'Estimated interruptions']} />
            <Bar name="Estimated interruptions" dataKey="events" radius={[5, 5, 0, 0]} maxBarSize={42}>
              {trend.map((point) => <Cell key={point.month} fill={point.events === peak ? '#e3a72f' : '#167b72'} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      ) : <EmptyState title="No monthly trend to show" body="The current filters leave no records with a parsed advisory date." />}
      <p className="chart-note"><Info size={13} /> Limited to {targetYear ?? 'the dataset target year'} dates through collection. Amber marks the highest month. Excluded: {missingDateCount} posts without an advisory date and {futureDateCount} future-dated records pending review.</p>
    </div>
  )
}

export function HoursChart({ trend, timedGroups, totalGroups, targetYear, futureDateCount }: { trend: Array<{ month: string; events: number; hours: number; timedEvents: number }>; timedGroups: number; totalGroups: number; targetYear?: string; futureDateCount: number }) {
  const chartData = trend.map((point) => ({
    ...point,
    hours: point.timedEvents ? Number(point.hours.toFixed(2)) : null,
  }))
  const hasHours = chartData.some((point) => point.hours != null)
  return (
    <div className="chart-card chart-large">
      {hasHours ? (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 18, right: 18, left: 4, bottom: 4 }}>
            <CartesianGrid vertical={false} stroke="#e8ecea" />
            <XAxis dataKey="month" tickFormatter={formatMonth} tickLine={false} axisLine={false} tick={{ fill: '#667975', fontSize: 12 }} />
            <YAxis unit="h" tickLine={false} axisLine={false} tick={{ fill: '#667975', fontSize: 12 }} />
            <Tooltip contentStyle={TOOLTIP_STYLE} labelFormatter={(label) => formatMonth(String(label))} formatter={(value) => [`${Number(value).toFixed(1)} h`, 'Announced hours']} />
            <Bar name="Announced hours" dataKey="hours" fill="#2d6574" radius={[5, 5, 0, 0]} maxBarSize={42} />
          </BarChart>
        </ResponsiveContainer>
      ) : <EmptyState title="Not enough duration data" body="No estimated interruptions in the current view include announced hours." />}
      <p className="chart-note"><Info size={13} /> Through the collection date: {timedGroups} of {totalGroups} estimated interruptions include duration. Missing bars mean insufficient data, not zero hours. {futureDateCount} future-dated records are excluded.</p>
    </div>
  )
}

export function CauseChart({ data }: { data: Array<{ name: string; value: number }> }) {
  return data.length ? (
    <ResponsiveContainer width="100%" height="85%">
      <BarChart data={data.slice(0, 7)} layout="vertical" margin={{ top: 8, right: 22, left: 14, bottom: 0 }}>
        <CartesianGrid horizontal={false} stroke="#e8ecea" />
        <XAxis type="number" allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#667975', fontSize: 11 }} />
        <YAxis type="category" dataKey="name" width={128} tickFormatter={labelize} axisLine={false} tickLine={false} tick={{ fill: '#405652', fontSize: 11 }} />
        <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value) => [value, 'Posts']} labelFormatter={(value) => labelize(String(value ?? 'Unknown'))} />
        <Bar dataKey="value" fill="#167b72" radius={[0, 5, 5, 0]} maxBarSize={24} />
      </BarChart>
    </ResponsiveContainer>
  ) : <EmptyState title="No cause data" body="No cause categories match the active filters." />
}

export function AttributionChart({ data, total }: { data: Array<{ name: string; value: number }>; total: number }) {
  return data.length ? (
    <div className="attribution-layout">
      <div className="donut-wrap">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="60%" outerRadius="88%" paddingAngle={2}>{data.map((entry, index) => <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />)}</Pie>
            <Tooltip
              cursor={false}
              allowEscapeViewBox={{ x: true, y: true }}
              wrapperStyle={{ zIndex: 20 }}
              content={({ active, payload }) => {
                const entry = payload?.[0]
                if (!active || !entry) return null
                const value = Number(entry.value ?? 0)
                const percentage = total ? (value / total) * 100 : 0
                return (
                  <div className="attribution-tooltip">
                    <div><i style={{ background: entry.color ?? '#167b72' }} /><strong>{labelize(String(entry.name ?? 'Unknown'))}</strong></div>
                    <b>{value.toLocaleString('en-PH')} matching posts</b>
                    <em>{percentage.toFixed(1)}% of posts in the current view</em>
                  </div>
                )
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-center"><strong>{total}</strong><span>matching posts</span></div>
      </div>
      <div className="attribution-breakdown" aria-label="Attribution percentage breakdown">
        {data.map((entry, index) => {
          const percentage = total ? (entry.value / total) * 100 : 0
          return (
            <div className="attribution-row" key={entry.name}>
              <i style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />
              <span><strong>{labelize(entry.name)}</strong><small>Source-reported attribution</small></span>
              <b>{entry.value.toLocaleString('en-PH')} posts</b>
              <em>{percentage.toFixed(1)}%</em>
            </div>
          )
        })}
      </div>
    </div>
  ) : <EmptyState title="No attribution data" body="No records match the active filters." />
}

export function WeekdayChart({ data }: { data: Array<{ day: string; events: number }> }) {
  return (
    <ResponsiveContainer width="100%" height="85%">
      <BarChart data={data} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="#e8ecea" />
        <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#667975', fontSize: 11 }} />
        <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#667975', fontSize: 11 }} />
        <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value) => [value, 'Estimated interruptions']} />
        <Bar dataKey="events" fill="#2d6574" radius={[5, 5, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function AttributionNote() {
  return <p className="panel-note"><AlertCircle size={13} /> “NGCP” means the post attributes or relates the interruption to NGCP; it does not establish fault.</p>
}
