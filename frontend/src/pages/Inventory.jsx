import { motion } from 'framer-motion'
import { useComponents, useSuppliers } from '../hooks/useApi'
import { Package, Users, CheckCircle2, XCircle, Clock } from 'lucide-react'

const stagger = {
  animate: { transition: { staggerChildren: 0.06 } },
}
const item = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.28 } },
}

function CriticalityBadge({ level }) {
  const cfg = {
    CRITICAL: { color: '#EF4444', bg: 'rgba(239,68,68,0.1)', border: 'rgba(239,68,68,0.2)' },
    HIGH:     { color: '#C8801A', bg: 'rgba(200,128,26,0.1)', border: 'rgba(200,128,26,0.2)' },
    MEDIUM:   { color: '#60A5FA', bg: 'rgba(96,165,250,0.1)', border: 'rgba(96,165,250,0.2)' },
    LOW:      { color: '#22C55E', bg: 'rgba(34,197,94,0.08)', border: 'rgba(34,197,94,0.2)' },
  }[level] ?? { color: '#5E7A98', bg: 'transparent', border: 'rgba(94,122,152,0.2)' }

  return (
    <span className="font-mono text-[0.6rem] tracking-[0.07em] px-2 py-0.5 rounded-md"
      style={{ color: cfg.color, background: cfg.bg, border: `1px solid ${cfg.border}` }}>
      {level ?? '—'}
    </span>
  )
}

function RiskBar({ value }) {
  const pct   = Math.min(100, Math.round((value ?? 0) * 100))
  const color = pct >= 65 ? '#EF4444' : pct >= 35 ? '#C8801A' : '#22C55E'
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 rounded-full overflow-hidden min-w-[60px]"
        style={{ background: 'rgba(255,255,255,0.06)' }}>
        <motion.div className="h-full rounded-full" style={{ background: color }}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.7, ease: 'easeOut' }} />
      </div>
      <span className="font-mono text-[0.65rem] w-7 text-right" style={{ color }}>{pct}%</span>
    </div>
  )
}

export default function Inventory() {
  const { data: components, loading: lC } = useComponents()
  const { data: suppliers,  loading: lS } = useSuppliers()

  return (
    <motion.div variants={stagger} initial="initial" animate="animate" className="space-y-8">

      {/* Header */}
      <motion.div variants={item}>
        <h1 className="font-display text-fg-primary font-bold text-3xl tracking-tight mb-1">
          Inventory
        </h1>
        <p className="font-body text-fg-secondary text-sm">
          Component criticality registry and supplier capability matrix
        </p>
      </motion.div>

      {/* Components */}
      <motion.div variants={item} className="rounded-xl overflow-hidden"
        style={{ background: '#0A1628', border: '1px solid rgba(255,255,255,0.07)' }}>
        <div className="px-6 py-4 flex items-center gap-3"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
          <Package size={14} color="#C8801A" />
          <span className="font-body text-fg-primary text-sm font-semibold">Critical Components</span>
          <span className="ml-auto font-mono text-[0.62rem] text-fg-muted">
            {components?.length ?? 0} components
          </span>
        </div>
        {lC ? (
          <div className="h-32 flex items-center justify-center">
            <motion.div className="font-mono text-fg-muted text-xs"
              animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.5, repeat: Infinity }}>
              Loading…
            </motion.div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="cg-table">
              <thead>
                <tr>
                  <th>Component</th>
                  <th>Criticality</th>
                  <th>Lead Time</th>
                  <th>Has Substitute</th>
                  <th>Known Suppliers</th>
                </tr>
              </thead>
              <tbody>
                {(components ?? []).map((c, i) => (
                  <tr key={i}>
                    <td className="font-medium">{c.name}</td>
                    <td><CriticalityBadge level={c.criticality} /></td>
                    <td>
                      <div className="flex items-center gap-1.5 text-fg-secondary">
                        <Clock size={11} />
                        <span>{c.lead_time_days != null ? `${c.lead_time_days} days` : '—'}</span>
                      </div>
                    </td>
                    <td>
                      {c.has_substitute == null ? (
                        <span className="text-fg-muted">—</span>
                      ) : c.has_substitute ? (
                        <div className="flex items-center gap-1.5" style={{ color: '#22C55E' }}>
                          <CheckCircle2 size={12} /> <span className="text-xs">Yes</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5" style={{ color: '#EF4444' }}>
                          <XCircle size={12} /> <span className="text-xs">No</span>
                        </div>
                      )}
                    </td>
                    <td>
                      <span className="font-mono text-fg-secondary">{c.known_suppliers ?? 0}</span>
                    </td>
                  </tr>
                ))}
                {!components?.length && (
                  <tr><td colSpan={5} className="text-center text-fg-muted py-8">No data</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>

      {/* Suppliers */}
      <motion.div variants={item} className="rounded-xl overflow-hidden"
        style={{ background: '#0A1628', border: '1px solid rgba(255,255,255,0.07)' }}>
        <div className="px-6 py-4 flex items-center gap-3"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
          <Users size={14} color="#C8801A" />
          <span className="font-body text-fg-primary text-sm font-semibold">Supplier Matrix</span>
          <span className="ml-auto font-mono text-[0.62rem] text-fg-muted">
            {suppliers?.length ?? 0} suppliers
          </span>
        </div>
        {lS ? (
          <div className="h-32 flex items-center justify-center">
            <motion.div className="font-mono text-fg-muted text-xs"
              animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.5, repeat: Infinity }}>
              Loading…
            </motion.div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="cg-table">
              <thead>
                <tr>
                  <th>Supplier</th>
                  <th>Tier</th>
                  <th>Country</th>
                  <th>Capabilities</th>
                  <th style={{ minWidth: 140 }}>Risk Score</th>
                </tr>
              </thead>
              <tbody>
                {(suppliers ?? []).map((s, i) => (
                  <tr key={i}>
                    <td className="font-medium">{s.name}</td>
                    <td>
                      <span className="font-mono text-[0.65rem] px-2 py-0.5 rounded"
                        style={{ background: 'rgba(255,255,255,0.05)', color: '#8B949E' }}>
                        T{s.tier ?? '?'}
                      </span>
                    </td>
                    <td className="text-fg-secondary">{s.country ?? '—'}</td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        {(s.capabilities ?? []).slice(0, 3).map((cap, j) => (
                          <span key={j} className="font-mono text-[0.58rem] px-1.5 py-0.5 rounded"
                            style={{ background: 'rgba(96,165,250,0.08)', color: '#60A5FA', border: '1px solid rgba(96,165,250,0.15)' }}>
                            {cap}
                          </span>
                        ))}
                        {(s.capabilities?.length ?? 0) > 3 && (
                          <span className="font-mono text-[0.58rem] text-fg-muted px-1">
                            +{s.capabilities.length - 3}
                          </span>
                        )}
                      </div>
                    </td>
                    <td><RiskBar value={s.risk_score} /></td>
                  </tr>
                ))}
                {!suppliers?.length && (
                  <tr><td colSpan={5} className="text-center text-fg-muted py-8">No data</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>
    </motion.div>
  )
}
