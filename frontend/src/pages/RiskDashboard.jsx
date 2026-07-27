import { motion } from 'framer-motion'
import { useRiskSuppliers, useRiskGeographic, useRiskEvents } from '../hooks/useApi'
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  RadarChart, PolarGrid, PolarAngleAxis, Radar, Cell,
} from 'recharts'
import { ShieldAlert, Globe, Zap } from 'lucide-react'

const stagger = {
  animate: { transition: { staggerChildren: 0.06 } },
}
const item = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.28 } },
}

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg px-3 py-2 font-body text-xs shadow-xl"
      style={{ background: '#0F1E36', border: '1px solid rgba(255,255,255,0.1)', color: '#D2E4F6' }}>
      <div className="text-fg-secondary mb-1">{label}</div>
      {payload.map(p => (
        <div key={p.dataKey} style={{ color: p.color || '#C8801A' }}>
          {p.name}: {p.value}
        </div>
      ))}
    </div>
  )
}

function SeverityBadge({ severity }) {
  const cfg = {
    CRITICAL: { color: '#EF4444', bg: 'rgba(239,68,68,0.1)', border: 'rgba(239,68,68,0.2)' },
    HIGH:     { color: '#C8801A', bg: 'rgba(200,128,26,0.1)', border: 'rgba(200,128,26,0.2)' },
    MEDIUM:   { color: '#60A5FA', bg: 'rgba(96,165,250,0.1)', border: 'rgba(96,165,250,0.2)' },
    LOW:      { color: '#5E7A98', bg: 'rgba(94,122,152,0.1)', border: 'rgba(94,122,152,0.2)' },
  }[severity] ?? { color: '#5E7A98', bg: 'rgba(94,122,152,0.08)', border: 'rgba(94,122,152,0.2)' }

  return (
    <span className="font-mono text-[0.6rem] tracking-[0.07em] px-2 py-0.5 rounded-md"
      style={{ color: cfg.color, background: cfg.bg, border: `1px solid ${cfg.border}` }}>
      {severity}
    </span>
  )
}

function RiskBar({ value, max = 100 }) {
  const pct = Math.min(100, value ?? 0)
  const color = pct >= 65 ? '#EF4444' : pct >= 35 ? '#C8801A' : '#22C55E'
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.06)' }}>
        <motion.div className="h-full rounded-full"
          style={{ background: color }}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.7, ease: 'easeOut' }} />
      </div>
      <span className="font-mono text-[0.65rem] w-7 text-right" style={{ color }}>{pct}%</span>
    </div>
  )
}

export default function RiskDashboard() {
  const { data: suppliers, loading: lS }  = useRiskSuppliers()
  const { data: geoData,   loading: lG }  = useRiskGeographic()
  const { data: events,    loading: lE }  = useRiskEvents()

  const loading = lS || lG || lE

  const radarData = (geoData ?? []).slice(0, 6).map(r => ({
    region: r.region?.split(' ')[0] ?? '?',
    risk:   r.avg_risk ?? 0,
  }))

  return (
    <motion.div variants={stagger} initial="initial" animate="animate" className="space-y-8">

      {/* Header */}
      <motion.div variants={item}>
        <h1 className="font-display text-fg-primary font-bold text-3xl tracking-tight mb-1">
          Risk Analysis
        </h1>
        <p className="font-body text-fg-secondary text-sm">
          Supplier exposure, geographic concentration, and active impact events
        </p>
      </motion.div>

      {/* Top row: Supplier risk table + Geo radar */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Supplier risk bar chart */}
        <motion.div variants={item} className="rounded-xl p-6"
          style={{ background: '#0A1628', border: '1px solid rgba(255,255,255,0.07)' }}>
          <div className="flex items-center gap-2 mb-5">
            <ShieldAlert size={14} color="#C8801A" />
            <span className="font-body text-fg-primary text-sm font-semibold">Highest Risk Suppliers</span>
          </div>
          {loading ? (
            <div className="h-48 flex items-center justify-center">
              <motion.div className="font-mono text-fg-muted text-xs"
                animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.5, repeat: Infinity }}>
                Loading…
              </motion.div>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={suppliers ?? []} barSize={20} layout="vertical">
                <XAxis type="number" domain={[0, 100]}
                  tick={{ fontFamily: 'JetBrains Mono', fontSize: 10, fill: '#32485E' }}
                  axisLine={false} tickLine={false} tickFormatter={v => `${v}%`} />
                <YAxis dataKey="name" type="category" width={80}
                  tick={{ fontFamily: 'DM Sans', fontSize: 11, fill: '#5E7A98' }}
                  axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip />}
                  cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                <Bar dataKey="risk_score" name="Risk %" radius={[0, 4, 4, 0]}>
                  {(suppliers ?? []).map((s, i) => {
                    const v = s.risk_score ?? 0
                    return <Cell key={i} fill={v >= 65 ? '#EF4444' : v >= 35 ? '#C8801A' : '#22C55E'} fillOpacity={0.8} />
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </motion.div>

        {/* Geographic radar */}
        <motion.div variants={item} className="rounded-xl p-6"
          style={{ background: '#0A1628', border: '1px solid rgba(255,255,255,0.07)' }}>
          <div className="flex items-center gap-2 mb-5">
            <Globe size={14} color="#C8801A" />
            <span className="font-body text-fg-primary text-sm font-semibold">Geographic Concentration</span>
          </div>
          {loading ? (
            <div className="h-48 flex items-center justify-center">
              <motion.div className="font-mono text-fg-muted text-xs"
                animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.5, repeat: Infinity }}>
                Loading…
              </motion.div>
            </div>
          ) : radarData.length ? (
            <ResponsiveContainer width="100%" height={220}>
              <RadarChart data={radarData}>
                <PolarGrid stroke="rgba(255,255,255,0.06)" />
                <PolarAngleAxis dataKey="region"
                  tick={{ fontFamily: 'DM Sans', fontSize: 10, fill: '#5E7A98' }} />
                <Radar name="Avg Risk" dataKey="risk" stroke="#C8801A" fill="#C8801A" fillOpacity={0.15} strokeWidth={1.5} />
              </RadarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-48 flex items-center justify-center font-body text-fg-muted text-sm">
              No geographic data
            </div>
          )}
        </motion.div>
      </div>

      {/* Supplier risk table */}
      <motion.div variants={item} className="rounded-xl overflow-hidden"
        style={{ background: '#0A1628', border: '1px solid rgba(255,255,255,0.07)' }}>
        <div className="px-6 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
          <div className="flex items-center gap-2">
            <ShieldAlert size={14} color="#C8801A" />
            <span className="font-body text-fg-primary text-sm font-semibold">Supplier Risk Detail</span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="cg-table">
            <thead>
              <tr>
                <th>Supplier</th>
                <th>Country</th>
                <th>Tier</th>
                <th>Region</th>
                <th style={{ minWidth: 160 }}>Risk Score</th>
              </tr>
            </thead>
            <tbody>
              {(suppliers ?? []).map((s, i) => (
                <tr key={i}>
                  <td className="font-medium">{s.name}</td>
                  <td className="text-fg-secondary">{s.country ?? '—'}</td>
                  <td>
                    <span className="font-mono text-[0.65rem] text-fg-secondary">{s.tier ?? '—'}</span>
                  </td>
                  <td className="text-fg-secondary">{s.region ?? '—'}</td>
                  <td><RiskBar value={s.risk_score} /></td>
                </tr>
              ))}
              {!suppliers?.length && (
                <tr><td colSpan={5} className="text-center text-fg-muted py-8">No data</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </motion.div>

      {/* Active event impacts */}
      <motion.div variants={item} className="rounded-xl overflow-hidden"
        style={{ background: '#0A1628', border: '1px solid rgba(255,255,255,0.07)' }}>
        <div className="px-6 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
          <div className="flex items-center gap-2">
            <Zap size={14} color="#EF4444" />
            <span className="font-body text-fg-primary text-sm font-semibold">Active Event Impacts</span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="cg-table">
            <thead>
              <tr>
                <th>Supplier</th>
                <th>Event</th>
                <th>Type</th>
                <th>Severity</th>
                <th>Impact</th>
                <th>Recovery (days)</th>
                <th style={{ minWidth: 140 }}>Production Hit</th>
              </tr>
            </thead>
            <tbody>
              {(events ?? []).map((e, i) => (
                <tr key={i}>
                  <td className="font-medium">{e.supplier}</td>
                  <td className="text-fg-secondary">{e.event}</td>
                  <td className="text-fg-secondary">{e.event_type}</td>
                  <td><SeverityBadge severity={e.severity} /></td>
                  <td className="text-fg-secondary">{e.impact_level}</td>
                  <td className="font-mono text-fg-secondary">{e.recovery_days ?? '—'}</td>
                  <td><RiskBar value={e.impact_pct} /></td>
                </tr>
              ))}
              {!events?.length && (
                <tr><td colSpan={7} className="text-center text-fg-muted py-8">No active events</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </motion.div>
    </motion.div>
  )
}
