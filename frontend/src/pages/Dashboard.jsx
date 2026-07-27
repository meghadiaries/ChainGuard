import { motion } from 'framer-motion'
import { useStats } from '../hooks/useApi'
import RiskRadar from '../components/RiskRadar'
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis,
  Tooltip, ResponsiveContainer, Cell,
} from 'recharts'
import { AlertTriangle, TrendingUp, MapPin, Cpu } from 'lucide-react'

const stagger = {
  animate: { transition: { staggerChildren: 0.07 } },
}
const item = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.3, ease: 'easeOut' } },
}

const SECTION_LABEL = ({ children }) => (
  <div className="font-mono text-fg-muted text-[0.6rem] tracking-[0.12em] uppercase mb-3">
    {children}
  </div>
)

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg px-3 py-2 font-body text-xs shadow-xl"
      style={{ background: '#0F1E36', border: '1px solid rgba(255,255,255,0.1)', color: '#D2E4F6' }}>
      <div className="text-fg-secondary mb-1">{label}</div>
      {payload.map(p => (
        <div key={p.dataKey} style={{ color: p.color }}>
          {p.name}: {p.value}
        </div>
      ))}
    </div>
  )
}

export default function Dashboard() {
  const { data: stats, loading, error } = useStats()

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <motion.div className="flex gap-2" animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 1.5, repeat: Infinity }}>
        {[0,1,2].map(i => (
          <div key={i} className="w-2 h-2 rounded-full bg-amber" style={{ animationDelay: `${i*0.15}s` }} />
        ))}
      </motion.div>
    </div>
  )

  if (error) return (
    <div className="flex flex-col items-center justify-center h-64 gap-3">
      <AlertTriangle size={24} color="#EF4444" />
      <div className="font-body text-fg-secondary text-sm">
        Cannot reach API — make sure Docker services are running.
      </div>
      <code className="font-mono text-xs text-fg-muted">docker compose up -d</code>
    </div>
  )

  // Build chart data from node counts
  const nodeChartData = (stats?.node_counts ?? []).map(r => ({
    name: r.label ?? '?',
    count: r.count,
  }))

  const relChartData = (stats?.rel_counts ?? []).map(r => ({
    name: r.rel_type ?? '?',
    count: r.count,
  }))

  const COLORS = ['#60A5FA', '#C8801A', '#22C55E', '#8B949E', '#EF4444', '#A78BFA']

  return (
    <motion.div variants={stagger} initial="initial" animate="animate" className="space-y-8">

      {/* Page header */}
      <motion.div variants={item}>
        <h1 className="font-display text-fg-primary font-bold text-3xl tracking-tight mb-1">
          Overview
        </h1>
        <p className="font-body text-fg-secondary text-sm">
          Supply chain health at a glance · Phase 1 of 5
        </p>
      </motion.div>

      {/* Signature element */}
      <motion.div variants={item}>
        <RiskRadar stats={stats} />
      </motion.div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Node distribution */}
        <motion.div variants={item}
          className="rounded-xl p-6"
          style={{
            background: '#0A1628',
            border: '1px solid rgba(255,255,255,0.07)',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.04)',
          }}
        >
          <SECTION_LABEL>Node Distribution</SECTION_LABEL>
          <div className="flex items-center gap-2 mb-4">
            <Cpu size={14} color="#C8801A" />
            <span className="font-body text-fg-primary text-sm font-medium">Entity Types</span>
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={nodeChartData} barSize={28}>
              <XAxis dataKey="name" tick={{ fontFamily: 'DM Sans', fontSize: 11, fill: '#5E7A98' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontFamily: 'JetBrains Mono', fontSize: 10, fill: '#32485E' }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
              <Bar dataKey="count" name="Count" radius={[4,4,0,0]}>
                {nodeChartData.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} fillOpacity={0.85} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </motion.div>

        {/* Relationship distribution */}
        <motion.div variants={item}
          className="rounded-xl p-6"
          style={{
            background: '#0A1628',
            border: '1px solid rgba(255,255,255,0.07)',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.04)',
          }}
        >
          <SECTION_LABEL>Relationship Distribution</SECTION_LABEL>
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp size={14} color="#C8801A" />
            <span className="font-body text-fg-primary text-sm font-medium">Edge Types</span>
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={relChartData} barSize={28} layout="vertical">
              <XAxis type="number" tick={{ fontFamily: 'JetBrains Mono', fontSize: 10, fill: '#32485E' }} axisLine={false} tickLine={false} />
              <YAxis dataKey="name" type="category" width={110} tick={{ fontFamily: 'DM Sans', fontSize: 10, fill: '#5E7A98' }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
              <Bar dataKey="count" name="Count" radius={[0,4,4,0]}>
                {relChartData.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} fillOpacity={0.7} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </motion.div>
      </div>

      {/* Active events + SPOFs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Active Events */}
        <motion.div variants={item}
          className="rounded-xl overflow-hidden"
          style={{ background: '#0A1628', border: '1px solid rgba(255,255,255,0.07)' }}
        >
          <div className="px-5 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
            <div className="flex items-center gap-2">
              <AlertTriangle size={13} color="#EF4444" />
              <span className="font-body text-fg-primary text-sm font-medium">Active Risk Events</span>
              {stats?.active_events?.length > 0 && (
                <span className="ml-auto font-mono text-[0.62rem] px-2 py-0.5 rounded-full"
                  style={{ background: 'rgba(239,68,68,0.1)', color: '#EF4444', border: '1px solid rgba(239,68,68,0.2)' }}>
                  {stats.active_events.length} active
                </span>
              )}
            </div>
          </div>
          <div className="divide-y" style={{ borderColor: 'rgba(255,255,255,0.04)' }}>
            {stats?.active_events?.length ? stats.active_events.map((ev, i) => {
              const c = ev.severity === 'CRITICAL' ? '#EF4444' : ev.severity === 'HIGH' ? '#C8801A' : '#5E7A98'
              return (
                <div key={i} className="px-5 py-3 flex items-start gap-3">
                  <div className="w-1 rounded-full mt-1 flex-shrink-0 h-4" style={{ background: c }} />
                  <div className="flex-1 min-w-0">
                    <div className="font-body text-fg-primary text-sm truncate">{ev.name}</div>
                    <div className="font-mono text-[0.65rem] mt-0.5" style={{ color: c }}>
                      {ev.severity} · {ev.type}
                    </div>
                  </div>
                </div>
              )
            }) : (
              <div className="px-5 py-6 text-center font-body text-fg-muted text-sm">
                No active events
              </div>
            )}
          </div>
        </motion.div>

        {/* SPOFs */}
        <motion.div variants={item}
          className="rounded-xl overflow-hidden"
          style={{ background: '#0A1628', border: '1px solid rgba(255,255,255,0.07)' }}
        >
          <div className="px-5 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
            <div className="flex items-center gap-2">
              <MapPin size={13} color="#C8801A" />
              <span className="font-body text-fg-primary text-sm font-medium">Single Points of Failure</span>
              {stats?.sole_sources?.length > 0 && (
                <span className="ml-auto font-mono text-[0.62rem] px-2 py-0.5 rounded-full"
                  style={{ background: 'rgba(200,128,26,0.1)', color: '#C8801A', border: '1px solid rgba(200,128,26,0.22)' }}>
                  {stats.sole_sources.length} detected
                </span>
              )}
            </div>
          </div>
          <div className="divide-y" style={{ borderColor: 'rgba(255,255,255,0.04)' }}>
            {stats?.sole_sources?.length ? stats.sole_sources.map((s, i) => {
              const risk = Math.round((s.risk_score ?? 0) * 100)
              return (
                <div key={i} className="px-5 py-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-body text-fg-primary text-sm font-medium">{s.supplier}</span>
                    <span className="font-mono text-[0.65rem] text-amber">{risk}%</span>
                  </div>
                  <div className="font-body text-fg-secondary text-xs mb-2">{s.component}</div>
                  {/* Risk bar */}
                  <div className="h-1 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.06)' }}>
                    <motion.div
                      className="h-full rounded-full"
                      style={{ background: risk >= 65 ? '#EF4444' : '#C8801A' }}
                      initial={{ width: 0 }}
                      animate={{ width: `${risk}%` }}
                      transition={{ delay: 0.3 + i * 0.1, duration: 0.6, ease: 'easeOut' }}
                    />
                  </div>
                </div>
              )
            }) : (
              <div className="px-5 py-6 text-center font-body text-fg-muted text-sm">
                No single-source suppliers detected
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </motion.div>
  )
}
