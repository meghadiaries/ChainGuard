/**
 * GraphView.jsx (REWRITTEN)
 * =========================
 * Thin orchestrator page. Manages shared state and wires child components.
 *
 * ARCHITECTURAL DECISION — Why this file is intentionally thin:
 * ───────────────────────────────────────────────────────────────
 * Before this rewrite, GraphView.jsx was 320 lines mixing:
 *   - Physics simulation
 *   - Canvas rendering
 *   - Tooltip logic
 *   - Filter bar UI
 *   - Legend
 * Now it manages exactly 4 pieces of shared state:
 *   1. selectedRels   — which relationship types are active (filter bar)
 *   2. selectedNode   — which node the user clicked (drives NodeDrawer)
 *   3. hoveredNode    — which node the cursor is over (drives highlighting)
 *   4. canvasRef      — imperative handle to GraphCanvas
 *
 * Every other piece of state is local to the child that owns it.
 * This is the "Lifting State Up" pattern from the React docs — but
 * applied minimally: only lift what two or more children need.
 */
import { useState, useRef, useCallback, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Filter, Network } from 'lucide-react'

import { useGraph, useAllNodes }    from '../hooks/useApi'
import useGraphPhysics              from '../hooks/useGraphPhysics'

import GraphCanvas, { NODE_COLORS, EDGE_COLORS } from '../components/graph/GraphCanvas'
import NodeDrawer    from '../components/graph/NodeDrawer'
import GraphSearch   from '../components/graph/GraphSearch'
import GraphLegend   from '../components/graph/GraphLegend'
import GraphControls from '../components/graph/GraphControls'

const REL_OPTIONS = ['SUPPLIES_TO', 'PRODUCES', 'DEPENDS_ON', 'LOCATED_IN', 'AFFECTED_BY']

// ── Build graph from API records ────────────────────────────────────────────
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

// ── Tooltip Component ────────────────────────────────────────────────────────
function HoverTooltip({ node, mousePos }) {
  if (!node || !mousePos) return null
  const color = NODE_COLORS[node.type] ?? '#8B949E'
  return (
    <div style={{
      position: 'fixed', zIndex: 50, pointerEvents: 'none',
      left: mousePos.x + 16, top: mousePos.y - 8,
      background: 'rgba(10,22,40,0.94)',
      backdropFilter: 'blur(8px)',
      border: '1px solid rgba(255,255,255,0.1)',
      borderRadius: 8, padding: '8px 12px',
      boxShadow: '0 8px 28px rgba(0,0,0,0.5)',
      maxWidth: 220,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 3 }}>
        <div style={{ width: 7, height: 7, borderRadius: '50%', background: color, flexShrink: 0 }} />
        <span style={{
          fontSize: '0.82rem', fontWeight: 600, color: '#D2E4F6',
          fontFamily: '"DM Sans", sans-serif',
        }}>{node.label}</span>
      </div>
      <span style={{
        fontSize: '0.65rem', fontFamily: '"JetBrains Mono", monospace',
        color, letterSpacing: '0.06em',
      }}>{node.type}</span>
    </div>
  )
}

// ── Canvas container with responsive sizing ──────────────────────────────────
function useContainerSize(ref) {
  const [size, setSize] = useState({ width: 900, height: 560 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(entries => {
      for (const entry of entries) {
        const { width } = entry.contentRect
        setSize({ width: Math.max(400, Math.round(width)), height: 560 })
      }
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return size
}

// ════════════════════════════════════════════════════════════════════════════
// Main Page Component
// ════════════════════════════════════════════════════════════════════════════
export default function GraphView() {
  // ── Shared state (the only state this page owns) ─────────────────────
  const [selectedRels,  setSelectedRels]  = useState(['SUPPLIES_TO', 'PRODUCES', 'AFFECTED_BY'])
  const [selectedNode,  setSelectedNode]  = useState(null)    // node object or null
  const [hoveredNode,   setHoveredNode]   = useState(null)    // node object or null
  const [mousePos,      setMousePos]      = useState(null)    // {x, y} for tooltip
  const [flashNodeId,   setFlashNodeId]   = useState(null)

  const canvasRef    = useRef(null)
  const containerRef = useRef(null)
  const physics      = useGraphPhysics()
  const { width, height } = useContainerSize(containerRef)

  // ── Data hooks ──────────────────────────────────────────────────────
  const rels                       = selectedRels.join('|')
  const { data: records, loading } = useGraph(rels)
  const { data: allNodes }         = useAllNodes()

  const graph = records ? buildGraph(records) : { nodes: [], edges: [] }

  // ── Callbacks ───────────────────────────────────────────────────────
  const handleNodeClick = useCallback((node) => {
    setSelectedNode(prev => prev?.id === node.id ? null : node)
  }, [])

  const handleNodeHover = useCallback((node) => {
    setHoveredNode(node)
  }, [])

  // Track mouse for tooltip
  useEffect(() => {
    function onMove(e) { setMousePos({ x: e.clientX, y: e.clientY }) }
    window.addEventListener('mousemove', onMove)
    return () => window.removeEventListener('mousemove', onMove)
  }, [])

  // ── Search select → pan + flash ────────────────────────────────────
  const handleSearchSelect = useCallback((apiNode) => {
    // apiNode has { id, name, label } from /api/graph/nodes/all
    // Find matching graph node (id from API is neo4j id, graph node id is stringified)
    const graphNode = graph.nodes.find(n => n.id === String(apiNode.id))
    if (graphNode) {
      canvasRef.current?.panToNode(graphNode.id)
      canvasRef.current?.triggerFlash(graphNode.id)
      setSelectedNode(graphNode)
    } else {
      // Node not currently visible (filtered out). Still try to pan.
      canvasRef.current?.panToNode(String(apiNode.id))
      canvasRef.current?.triggerFlash(String(apiNode.id))
    }
  }, [graph.nodes])

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* ── Header Row ──────────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h1 className="font-display" style={{
            color: '#D2E4F6', fontWeight: 700, fontSize: '1.8rem',
            letterSpacing: '-0.02em', lineHeight: 1.1, marginBottom: 4,
          }}>
            Network Graph
          </h1>
          <p style={{
            color: '#5E7A98', fontSize: '0.82rem',
            fontFamily: '"DM Sans", sans-serif',
          }}>
            Force-directed topology · {graph.nodes.length} nodes · {graph.edges.length} edges
          </p>
        </div>

        <GraphSearch allNodes={allNodes} onSelect={handleSearchSelect} />
      </div>

      {/* ── Filter Bar ──────────────────────────────────────────────── */}
      <div style={{
        background: '#0A1628', border: '1px solid rgba(255,255,255,0.07)',
        borderRadius: 12, padding: '12px 18px',
        display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginRight: 8 }}>
          <Filter size={12} color="#32485E" />
          <span style={{
            fontSize: '0.6rem', fontFamily: '"JetBrains Mono", monospace',
            color: '#32485E', letterSpacing: '0.1em', textTransform: 'uppercase',
          }}>Relationship Types</span>
        </div>
        {REL_OPTIONS.map(rel => {
          const active = selectedRels.includes(rel)
          const c      = EDGE_COLORS[rel] ?? '#5E7A98'
          return (
            <button key={rel}
              onClick={() => setSelectedRels(prev =>
                prev.includes(rel) ? prev.filter(r => r !== rel) : [...prev, rel]
              )}
              style={{
                fontFamily: '"JetBrains Mono", monospace',
                fontSize: '0.62rem', letterSpacing: '0.05em',
                padding: '5px 12px', borderRadius: 8,
                background: active ? c + '18' : 'rgba(255,255,255,0.03)',
                border: `1px solid ${active ? c + '40' : 'rgba(255,255,255,0.08)'}`,
                color: active ? c : '#5E7A98',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              {rel}
            </button>
          )
        })}
      </div>

      {/* ── Graph Area ──────────────────────────────────────────────── */}
      {loading ? (
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          height: 560, borderRadius: 12,
          background: '#030810', border: '1px solid rgba(255,255,255,0.06)',
        }}>
          <motion.div style={{
            fontFamily: '"JetBrains Mono", monospace', fontSize: '0.72rem', color: '#32485E',
          }} animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.5, repeat: Infinity }}>
            Loading graph data…
          </motion.div>
        </div>
      ) : !selectedRels.length ? (
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          height: 560, borderRadius: 12,
          background: '#030810', border: '1px solid rgba(255,255,255,0.06)',
          fontFamily: '"DM Sans", sans-serif', fontSize: '0.85rem', color: '#32485E',
        }}>
          Select at least one relationship type to render the graph.
        </div>
      ) : (
        <div ref={containerRef} style={{
          position: 'relative',
          borderRadius: 12,
          border: '1px solid rgba(255,255,255,0.06)',
          overflow: 'hidden',
        }}>
          <GraphCanvas
            ref={canvasRef}
            nodes={graph.nodes}
            edges={graph.edges}
            hoveredNodeId={hoveredNode?.id ?? null}
            selectedNodeId={selectedNode?.id ?? null}
            flashNodeId={flashNodeId}
            onNodeClick={handleNodeClick}
            onNodeHover={handleNodeHover}
            physics={physics}
            width={width}
            height={height}
          />
          <GraphLegend />
          <GraphControls
            canvasRef={canvasRef}
            isPaused={physics.isPaused}
            onPause={physics.pause}
            onResume={physics.resume}
          />
        </div>
      )}

      {/* ── Hover Tooltip ─────────────────────────────────────────── */}
      <HoverTooltip node={hoveredNode} mousePos={mousePos} />

      {/* ── Node Detail Drawer ────────────────────────────────────── */}
      <NodeDrawer node={selectedNode} onClose={() => setSelectedNode(null)} />
    </motion.div>
  )
}
