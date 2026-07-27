import { useState, useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { useGraph } from '../hooks/useApi'
import { Network, Filter } from 'lucide-react'

const REL_OPTIONS = ['SUPPLIES_TO', 'PRODUCES', 'DEPENDS_ON', 'LOCATED_IN', 'AFFECTED_BY']

const NODE_COLORS = {
  Supplier:         '#60A5FA',
  Component:        '#C8801A',
  Manufacturer:     '#22C55E',
  GeographicRegion: '#8B949E',
  RiskEvent:        '#EF4444',
}
const EDGE_COLORS = {
  SUPPLIES_TO: '#60A5FA',
  PRODUCES:    '#C8801A',
  DEPENDS_ON:  '#A78BFA',
  LOCATED_IN:  '#5E7A98',
  AFFECTED_BY: '#EF4444',
}

function buildGraph(records) {
  const nodesMap = {}
  const edges    = []

  for (const r of records) {
    if (r.src_id != null && r.src_name && !nodesMap[r.src_id]) {
      nodesMap[r.src_id] = {
        id:    String(r.src_id),
        label: r.src_name,
        type:  r.src_label ?? 'Unknown',
        color: NODE_COLORS[r.src_label] ?? '#8B949E',
      }
    }
    if (r.tgt_id != null && r.tgt_name && !nodesMap[r.tgt_id]) {
      nodesMap[r.tgt_id] = {
        id:    String(r.tgt_id),
        label: r.tgt_name,
        type:  r.tgt_label ?? 'Unknown',
        color: NODE_COLORS[r.tgt_label] ?? '#8B949E',
      }
    }
    if (r.src_id != null && r.tgt_id != null) {
      edges.push({
        id:     `${r.src_id}-${r.tgt_id}-${r.rel_type}`,
        source: String(r.src_id),
        target: String(r.tgt_id),
        type:   r.rel_type,
        color:  EDGE_COLORS[r.rel_type] ?? '#5E7A98',
      })
    }
  }
  return { nodes: Object.values(nodesMap), edges }
}

/** Simple force-directed layout using canvas (no extra library needed) */
function ForceGraph({ nodes, edges, width, height }) {
  const canvasRef = useRef(null)
  const stateRef  = useRef({ nodes: [], edges: [], animId: null, tooltip: null })
  const [tooltip, setTooltip] = useState(null)

  useEffect(() => {
    if (!nodes.length) return
    const W = width, H = height

    // Initialize positions with jitter
    const positions = {}
    nodes.forEach((n, i) => {
      const angle = (i / nodes.length) * 2 * Math.PI
      const r = Math.min(W, H) * 0.32
      positions[n.id] = {
        x: W/2 + r * Math.cos(angle) + (Math.random() - 0.5) * 40,
        y: H/2 + r * Math.sin(angle) + (Math.random() - 0.5) * 40,
        vx: 0, vy: 0,
      }
    })

    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')

    function tick() {
      // Force-directed simulation (simplified)
      const alpha = 0.08

      // Repulsion between nodes
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = positions[nodes[i].id], b = positions[nodes[j].id]
          const dx = a.x - b.x, dy = a.y - b.y
          const dist = Math.sqrt(dx*dx + dy*dy) || 1
          const force = (120 * 120) / (dist * dist) * alpha
          a.vx += dx / dist * force; a.vy += dy / dist * force
          b.vx -= dx / dist * force; b.vy -= dy / dist * force
        }
      }

      // Attraction along edges
      for (const e of edges) {
        const a = positions[e.source], b = positions[e.target]
        if (!a || !b) continue
        const dx = b.x - a.x, dy = b.y - a.y
        const dist = Math.sqrt(dx*dx + dy*dy) || 1
        const force = (dist - 120) * 0.015 * alpha
        a.vx += dx / dist * force; a.vy += dy / dist * force
        b.vx -= dx / dist * force; b.vy -= dy / dist * force
      }

      // Center gravity
      for (const n of nodes) {
        const p = positions[n.id]
        p.vx += (W/2 - p.x) * 0.001
        p.vy += (H/2 - p.y) * 0.001
        // Damping
        p.vx *= 0.85; p.vy *= 0.85
        p.x = Math.max(20, Math.min(W-20, p.x + p.vx))
        p.y = Math.max(20, Math.min(H-20, p.y + p.vy))
      }

      // Draw
      ctx.clearRect(0, 0, W, H)

      // Edges
      for (const e of edges) {
        const a = positions[e.source], b = positions[e.target]
        if (!a || !b) continue
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        ctx.strokeStyle = e.color + '55'
        ctx.lineWidth = 1.2
        ctx.stroke()

        // Arrowhead
        const angle = Math.atan2(b.y - a.y, b.x - a.x)
        const ar = 7, nx = b.x - Math.cos(angle)*10, ny = b.y - Math.sin(angle)*10
        ctx.beginPath()
        ctx.moveTo(nx, ny)
        ctx.lineTo(nx - ar * Math.cos(angle - 0.4), ny - ar * Math.sin(angle - 0.4))
        ctx.lineTo(nx - ar * Math.cos(angle + 0.4), ny - ar * Math.sin(angle + 0.4))
        ctx.closePath()
        ctx.fillStyle = e.color + '88'
        ctx.fill()
      }

      // Nodes
      for (const n of nodes) {
        const { x, y } = positions[n.id]
        const radius = n.type === 'Manufacturer' ? 9
          : n.type === 'RiskEvent' ? 8 : 7

        // Glow
        const grad = ctx.createRadialGradient(x, y, 0, x, y, radius * 2.5)
        grad.addColorStop(0, n.color + '30')
        grad.addColorStop(1, 'transparent')
        ctx.beginPath()
        ctx.arc(x, y, radius * 2.5, 0, 2*Math.PI)
        ctx.fillStyle = grad
        ctx.fill()

        // Node circle
        ctx.beginPath()
        ctx.arc(x, y, radius, 0, 2*Math.PI)
        ctx.fillStyle = n.color
        ctx.fill()
        ctx.strokeStyle = 'rgba(255,255,255,0.2)'
        ctx.lineWidth = 1
        ctx.stroke()

        // Label
        ctx.fillStyle = 'rgba(210,228,246,0.8)'
        ctx.font = '9px "DM Sans", sans-serif'
        ctx.textAlign = 'center'
        const maxLen = 12
        const lbl = n.label.length > maxLen ? n.label.slice(0, maxLen) + '…' : n.label
        ctx.fillText(lbl, x, y + radius + 11)
      }

      stateRef.current.animId = requestAnimationFrame(tick)
    }

    stateRef.current.positions = positions
    stateRef.current.animId = requestAnimationFrame(tick)

    // Mouse tooltip
    function onMouseMove(e) {
      const rect = canvas.getBoundingClientRect()
      const mx = e.clientX - rect.left, my = e.clientY - rect.top
      let found = null
      for (const n of nodes) {
        const { x, y } = positions[n.id]
        if (Math.hypot(mx - x, my - y) < 12) { found = { ...n, x: e.clientX, y: e.clientY }; break }
      }
      setTooltip(found)
    }
    canvas.addEventListener('mousemove', onMouseMove)

    return () => {
      cancelAnimationFrame(stateRef.current.animId)
      canvas.removeEventListener('mousemove', onMouseMove)
    }
  }, [nodes, edges, width, height])

  return (
    <div className="relative">
      <canvas ref={canvasRef} width={width} height={height}
        className="rounded-xl" style={{ background: '#060E1E' }} />
      {tooltip && (
        <div className="fixed z-50 pointer-events-none font-body text-xs rounded-lg px-3 py-2 shadow-xl"
          style={{
            left: tooltip.x + 12, top: tooltip.y - 10,
            background: '#0F1E36', border: '1px solid rgba(255,255,255,0.1)',
            color: '#D2E4F6',
          }}>
          <div className="font-medium">{tooltip.label}</div>
          <div className="text-fg-secondary mt-0.5">{tooltip.type}</div>
        </div>
      )}
    </div>
  )
}

export default function GraphView() {
  const [selected, setSelected] = useState(['SUPPLIES_TO', 'PRODUCES', 'AFFECTED_BY'])
  const rels = selected.join('|')
  const { data: records, loading } = useGraph(rels)

  const graph = records ? buildGraph(records) : { nodes: [], edges: [] }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }} className="space-y-6">

      {/* Header */}
      <div>
        <h1 className="font-display text-fg-primary font-bold text-3xl tracking-tight mb-1">
          Network Graph
        </h1>
        <p className="font-body text-fg-secondary text-sm">
          Force-directed supply chain topology · {graph.nodes.length} nodes · {graph.edges.length} edges
        </p>
      </div>

      {/* Filter bar */}
      <div className="rounded-xl px-5 py-4 flex flex-wrap items-center gap-3"
        style={{ background: '#0A1628', border: '1px solid rgba(255,255,255,0.07)' }}>
        <div className="flex items-center gap-2 mr-2">
          <Filter size={13} color="#5E7A98" />
          <span className="font-mono text-fg-muted text-[0.65rem] tracking-[0.08em] uppercase">
            Relationship Types
          </span>
        </div>
        {REL_OPTIONS.map(rel => {
          const active = selected.includes(rel)
          const c = EDGE_COLORS[rel] ?? '#5E7A98'
          return (
            <button key={rel} onClick={() => {
              setSelected(prev =>
                prev.includes(rel) ? prev.filter(r => r !== rel) : [...prev, rel]
              )
            }}
              className="font-mono text-[0.65rem] tracking-[0.06em] px-3 py-1.5 rounded-lg transition-all duration-150"
              style={{
                background: active ? c + '18' : 'rgba(255,255,255,0.03)',
                border: `1px solid ${active ? c + '45' : 'rgba(255,255,255,0.08)'}`,
                color: active ? c : '#5E7A98',
              }}
            >
              {rel}
            </button>
          )
        })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-3">
        {Object.entries(NODE_COLORS).map(([type, color]) => (
          <div key={type} className="flex items-center gap-2 font-body text-xs text-fg-secondary">
            <div className="w-2.5 h-2.5 rounded-full" style={{ background: color }} />
            {type}
          </div>
        ))}
      </div>

      {/* Graph canvas */}
      {loading ? (
        <div className="flex items-center justify-center h-96 rounded-xl"
          style={{ background: '#0A1628', border: '1px solid rgba(255,255,255,0.07)' }}>
          <motion.div className="font-mono text-fg-muted text-xs"
            animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.5, repeat: Infinity }}>
            Loading graph data…
          </motion.div>
        </div>
      ) : !selected.length ? (
        <div className="flex items-center justify-center h-96 rounded-xl font-body text-fg-muted text-sm"
          style={{ background: '#0A1628', border: '1px solid rgba(255,255,255,0.07)' }}>
          Select at least one relationship type above.
        </div>
      ) : (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}>
          <ForceGraph nodes={graph.nodes} edges={graph.edges} width={900} height={520} />
        </motion.div>
      )}

      {/* Edge type legend */}
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-4 font-body text-xs text-fg-secondary">
          {selected.map(rel => (
            <div key={rel} className="flex items-center gap-2">
              <div className="w-5 h-px" style={{ background: EDGE_COLORS[rel] ?? '#5E7A98' }} />
              {rel}
            </div>
          ))}
        </div>
      )}
    </motion.div>
  )
}
