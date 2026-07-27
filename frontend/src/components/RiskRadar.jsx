import { useEffect, useRef } from 'react'
import { motion } from 'framer-motion'

/**
 * RiskRadar — the signature component.
 *
 * A radar-scope SVG with:
 *  - Concentric guide rings
 *  - Radial dividers
 *  - CSS conic-gradient sweep (real radar feel)
 *  - Framer Motion progress arc (animates on mount)
 *  - Central readout of vulnerability %
 *  - 4 stat cells below
 *
 * Design rule: everything else in the UI defers to this.
 */
export default function RiskRadar({ stats }) {
  if (!stats) return null

  const incidents  = stats.active_events?.length  ?? 0
  const spofs      = stats.sole_sources?.length    ?? 0
  const vulnPct    = Math.min(100, incidents * 15 + spofs * 20)
  const totalNodes = stats.total_nodes ?? 0
  const totalRels  = stats.total_rels  ?? 0

  // Arc geometry
  const R    = 80          // progress arc radius
  const CIRC = 2 * Math.PI * R
  const dash = (vulnPct / 100) * CIRC

  const arcColor =
    vulnPct >= 65 ? '#EF4444'
    : vulnPct >= 35 ? '#C8801A'
    : '#22C55E'

  const label =
    vulnPct >= 65 ? 'HIGH RISK'
    : vulnPct >= 35 ? 'MODERATE'
    : 'NOMINAL'

  const labelColor =
    vulnPct >= 65 ? '#EF4444'
    : vulnPct >= 35 ? '#C8801A'
    : '#22C55E'

  const cells = [
    { val: totalNodes, label: 'Entities',   color: '#D2E4F6' },
    { val: totalRels,  label: 'Edges',      color: '#D2E4F6' },
    { val: incidents,  label: 'Incidents',  color: incidents > 0 ? '#EF4444' : '#22C55E' },
    { val: spofs,      label: 'SPOFs',      color: spofs > 0    ? '#C8801A' : '#22C55E' },
  ]

  return (
    <div
      className="rounded-2xl overflow-hidden relative"
      style={{
        background: 'linear-gradient(135deg, #0A1628 0%, #0F1E36 60%, #0A1628 100%)',
        border: '1px solid rgba(255,255,255,0.08)',
        boxShadow: '0 0 0 1px rgba(255,255,255,0.04), 0 24px 60px rgba(0,0,0,0.5)',
      }}
    >
      {/* Subtle amber glow top-right */}
      <div className="absolute top-0 right-0 w-80 h-80 pointer-events-none"
        style={{
          background: 'radial-gradient(ellipse at top right, rgba(200,128,26,0.06) 0%, transparent 60%)',
        }}
      />

      <div className="relative flex flex-col md:flex-row items-center gap-8 p-8">

        {/* ── Radar scope ───────────────────────── */}
        <div className="relative flex-shrink-0">

          {/* Rotating conic-gradient sweep — the radar ping */}
          <motion.div
            className="absolute inset-0 rounded-full pointer-events-none"
            style={{
              background:
                'conic-gradient(from 0deg, transparent 75%, rgba(200,128,26,0.18) 90%, rgba(200,128,26,0.04) 100%)',
            }}
            animate={{ rotate: 360 }}
            transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
          />

          {/* SVG: rings, dividers, arc, text */}
          <svg viewBox="0 0 200 200" width={210} height={210} aria-label={`Risk radar showing ${vulnPct}% vulnerability`}>

            {/* Outer glow ring */}
            <circle cx="100" cy="100" r="98"
              fill="none" stroke="rgba(200,128,26,0.06)" strokeWidth="1" />

            {/* Dark background */}
            <circle cx="100" cy="100" r="96"
              fill="#060E1E" />

            {/* Guide rings */}
            {[26, 52, 78].map(r => (
              <circle key={r} cx="100" cy="100" r={r}
                fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="1" />
            ))}

            {/* Radial dividers */}
            {[0, 45, 90, 135].map(angle => (
              <line key={angle}
                x1="100" y1="22" x2="100" y2="178"
                stroke="rgba(255,255,255,0.03)" strokeWidth="0.75"
                transform={`rotate(${angle} 100 100)`}
              />
            ))}

            {/* Progress arc — animates from 0 to vulnPct on mount */}
            <motion.circle
              cx="100" cy="100" r={R}
              fill="none"
              stroke={arcColor}
              strokeWidth="3.5"
              strokeLinecap="round"
              transform="rotate(-90 100 100)"
              initial={{ strokeDasharray: `0 ${CIRC}`, opacity: 0 }}
              animate={{ strokeDasharray: `${dash} ${CIRC}`, opacity: 1 }}
              transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
            />

            {/* Glow copy of arc */}
            <motion.circle
              cx="100" cy="100" r={R}
              fill="none"
              stroke={arcColor}
              strokeWidth="8"
              strokeLinecap="round"
              transform="rotate(-90 100 100)"
              opacity={0}
              initial={{ strokeDasharray: `0 ${CIRC}`, opacity: 0 }}
              animate={{ strokeDasharray: `${dash} ${CIRC}`, opacity: 0.12 }}
              transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
            />

            {/* Center: percentage */}
            <motion.text x="100" y="94" textAnchor="middle"
              fontFamily="'JetBrains Mono', monospace" fontWeight="700" fontSize="30"
              fill={arcColor}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.8, duration: 0.4 }}
            >
              {vulnPct}%
            </motion.text>

            {/* Center: label */}
            <motion.text x="100" y="113" textAnchor="middle"
              fontFamily="'DM Sans', sans-serif" fontSize="8.5" letterSpacing="2.5"
              fill="rgba(94,122,150,0.9)"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1, duration: 0.4 }}
            >
              VULNERABILITY
            </motion.text>

            {/* Status label */}
            <motion.text x="100" y="130" textAnchor="middle"
              fontFamily="'JetBrains Mono', monospace" fontSize="7" letterSpacing="1.5"
              fill={labelColor}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1.1, duration: 0.4 }}
            >
              {label}
            </motion.text>

            {/* Outer decorative ring */}
            <circle cx="100" cy="100" r="95"
              fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="0.5" />
          </svg>
        </div>

        {/* ── Right side: header + cells ─────────── */}
        <div className="flex-1 min-w-0 w-full">
          {/* Header */}
          <motion.div
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 }}
          >
            <div className="flex items-center gap-2 mb-1">
              <motion.div
                className="w-1.5 h-1.5 rounded-full"
                style={{ background: '#22C55E', boxShadow: '0 0 6px #22C55E' }}
                animate={{ opacity: [1, 0.3, 1] }}
                transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
              />
              <span className="font-mono text-[0.62rem] tracking-[0.1em]" style={{ color: '#22C55E' }}>
                LIVE · MONITORING
              </span>
            </div>
            <h1 className="font-display text-fg-primary font-bold text-2xl leading-tight mb-1">
              Cascade Risk Radar
            </h1>
            <p className="font-body text-fg-secondary text-sm">
              Real-time supply chain exposure · Neo4j knowledge graph
            </p>
          </motion.div>

          {/* Stat cells — 2×2 grid */}
          <div className="mt-6 grid grid-cols-2 gap-3">
            {cells.map(({ val, label: cellLabel, color }, i) => (
              <motion.div
                key={cellLabel}
                className="rounded-xl px-4 py-3"
                style={{
                  background: '#060E1E',
                  border: '1px solid rgba(255,255,255,0.06)',
                  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.04)',
                }}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 + i * 0.08, duration: 0.3 }}
                whileHover={{ y: -1, transition: { duration: 0.1 } }}
              >
                <div className="font-mono font-bold text-2xl leading-none"
                  style={{ color }}>
                  {val}
                </div>
                <div className="font-body text-fg-muted text-xs mt-1.5">
                  {cellLabel}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
