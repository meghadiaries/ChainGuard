/**
 * GraphCanvas.jsx
 * ===============
 * Pure canvas renderer for the force-directed graph.
 *
 * ARCHITECTURAL DECISIONS:
 *
 * 1. forwardRef + useImperativeHandle
 *    The parent (GraphView) needs to call zoomIn(), panToNode(), etc.
 *    Without forwardRef, the only way is prop-drilling callbacks — messy.
 *    With forwardRef, the parent does: canvasRef.current.panToNode(id)
 *    This is the React-blessed pattern for canvas/DOM imperative APIs.
 *
 * 2. Transform State (translate + scale) lives here, not in the physics hook.
 *    The physics hook owns node POSITIONS in physics space.
 *    This component owns the VIEWPORT (pan/zoom) that maps physics → screen.
 *
 * 3. Separate rendering layers drawn in order:
 *    a. Edges (dim, then highlighted)
 *    b. Nodes (dim, then highlighted, then selected)
 *    c. Labels
 *    Drawing order matters — later calls paint over earlier ones.
 *
 * 4. Hit testing uses screen-to-physics transform (inverse matrix).
 *    Mouse click at (mx, my) → subtract translate → divide by scale → physics coords.
 *
 * Props:
 *   nodes, edges         — graph data
 *   hoveredNodeId        — highlight this node + its edges
 *   selectedNodeId       — selected ring around this node
 *   flashNodeId          — play flash animation on this node (from search)
 *   onNodeClick(node)    — fires when a node is clicked
 *   onNodeHover(node|null) — fires on hover change
 *   physics              — { posRef, animRef, isPaused, tick, reset }
 *   width, height
 */
import { useRef, useEffect, useImperativeHandle, forwardRef, useState } from 'react'

// ── Design tokens (single source of truth) ────────────────────────────────
export const NODE_COLORS = {
  Supplier:         '#60A5FA',
  Component:        '#C8801A',
  Manufacturer:     '#22C55E',
  GeographicRegion: '#8B949E',
  RiskEvent:        '#EF4444',
}
export const EDGE_COLORS = {
  SUPPLIES_TO: '#60A5FA',
  PRODUCES:    '#C8801A',
  DEPENDS_ON:  '#A78BFA',
  LOCATED_IN:  '#5E7A98',
  AFFECTED_BY: '#EF4444',
}
const NODE_RADIUS = {
  Supplier:         8,
  Component:        7,
  Manufacturer:     11,
  GeographicRegion: 7,
  RiskEvent:        8,
}

/** Draw a shape based on node type */
function drawNodeShape(ctx, type, x, y, r) {
  ctx.beginPath()
  switch (type) {
    case 'Manufacturer':
      // Pentagon — visually distinct, largest nodes
      for (let i = 0; i < 5; i++) {
        const a = (i * 2 * Math.PI) / 5 - Math.PI / 2
        i === 0 ? ctx.moveTo(x + r * Math.cos(a), y + r * Math.sin(a))
                : ctx.lineTo(x + r * Math.cos(a), y + r * Math.sin(a))
      }
      ctx.closePath()
      break
    case 'Component':
      // Diamond (rotated square)
      ctx.moveTo(x, y - r)
      ctx.lineTo(x + r, y)
      ctx.lineTo(x, y + r)
      ctx.lineTo(x - r, y)
      ctx.closePath()
      break
    case 'GeographicRegion':
      // Rounded square
      ctx.roundRect(x - r, y - r, r * 2, r * 2, 3)
      break
    case 'RiskEvent':
      // Triangle — danger symbol
      ctx.moveTo(x, y - r)
      ctx.lineTo(x + r * 0.87, y + r * 0.5)
      ctx.lineTo(x - r * 0.87, y + r * 0.5)
      ctx.closePath()
      break
    default:
      // Circle — Supplier (default)
      ctx.arc(x, y, r, 0, 2 * Math.PI)
  }
}

/** Draw a curved arrow edge with arrowhead */
function drawEdge(ctx, ax, ay, bx, by, color, lineWidth = 1.2, opacity = 0.35) {
  const angle   = Math.atan2(by - ay, bx - ax)
  const targetR = 12  // stop arrow before node centre
  const ex = bx - Math.cos(angle) * targetR
  const ey = by - Math.sin(angle) * targetR

  ctx.beginPath()
  ctx.moveTo(ax, ay)
  ctx.lineTo(ex, ey)
  ctx.strokeStyle = color + Math.round(opacity * 255).toString(16).padStart(2, '0')
  ctx.lineWidth   = lineWidth
  ctx.stroke()

  // Arrowhead
  const ar = 6
  ctx.beginPath()
  ctx.moveTo(ex, ey)
  ctx.lineTo(ex - ar * Math.cos(angle - 0.4), ey - ar * Math.sin(angle - 0.4))
  ctx.lineTo(ex - ar * Math.cos(angle + 0.4), ey - ar * Math.sin(angle + 0.4))
  ctx.closePath()
  ctx.fillStyle = color + Math.round(opacity * 255).toString(16).padStart(2, '0')
  ctx.fill()
}

const GraphCanvas = forwardRef(function GraphCanvas(
  { nodes, edges, hoveredNodeId, selectedNodeId, flashNodeId,
    onNodeClick, onNodeHover, physics, width, height },
  ref
) {
  const canvasRef  = useRef(null)
  const viewRef    = useRef({ tx: 0, ty: 0, scale: 1 }) // viewport transform
  const flashRef   = useRef({ id: null, t: 0 })         // flash animation state
  const dragRef    = useRef({ active: false, nodeId: null, lastX: 0, lastY: 0 })

  // ── Imperative API exposed to parent via ref ─────────────────────────
  useImperativeHandle(ref, () => ({
    zoomIn()    { viewRef.current.scale = Math.min(4, viewRef.current.scale * 1.2) },
    zoomOut()   { viewRef.current.scale = Math.max(0.2, viewRef.current.scale / 1.2) },
    fitGraph()  {
      const pos = physics.posRef.current
      const ids = Object.keys(pos)
      if (!ids.length) return
      const xs = ids.map(id => pos[id].x), ys = ids.map(id => pos[id].y)
      const minX = Math.min(...xs), maxX = Math.max(...xs)
      const minY = Math.min(...ys), maxY = Math.max(...ys)
      const padX = 60, padY = 60
      const scaleX = (width  - padX * 2) / (maxX - minX || 1)
      const scaleY = (height - padY * 2) / (maxY - minY || 1)
      viewRef.current.scale = Math.min(scaleX, scaleY, 2)
      viewRef.current.tx    = padX - minX * viewRef.current.scale
      viewRef.current.ty    = padY - minY * viewRef.current.scale
    },
    centerGraph() {
      viewRef.current.tx = 0; viewRef.current.ty = 0; viewRef.current.scale = 1
    },
    resetPhysics() { physics.reset(nodes, width, height) },
    panToNode(nodeId) {
      const p = physics.posRef.current[nodeId]
      if (!p) return
      const s = viewRef.current.scale
      viewRef.current.tx = width  / 2 - p.x * s
      viewRef.current.ty = height / 2 - p.y * s
    },
    triggerFlash(nodeId) {
      flashRef.current = { id: nodeId, t: 1.0 }
    },
  }), [nodes, width, height, physics])

  // ── Screen → physics coordinate transform ───────────────────────────
  function screenToPhysics(sx, sy) {
    const { tx, ty, scale } = viewRef.current
    return { x: (sx - tx) / scale, y: (sy - ty) / scale }
  }

  function hitTest(sx, sy) {
    const { x, y } = screenToPhysics(sx, sy)
    const pos = physics.posRef.current
    for (const n of nodes) {
      const p = pos[n.id]
      if (!p) continue
      const r = (NODE_RADIUS[n.type] ?? 8) + 4 // extra 4px hit area
      if (Math.hypot(x - p.x, y - p.y) < r) return n
    }
    return null
  }

  // ── Main render + animation loop ─────────────────────────────────────
  useEffect(() => {
    if (!nodes.length) return
    physics.reset(nodes, width, height)

    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')

    // Build edge-neighbour lookup for hover dimming
    function getNeighbourIds(nodeId) {
      const set = new Set()
      for (const e of edges) {
        if (e.source === nodeId) set.add(e.target)
        if (e.target === nodeId) set.add(e.source)
      }
      return set
    }

    function render() {
      const { tx, ty, scale } = viewRef.current
      const pos = physics.posRef.current

      if (!physics.isPaused) {
        physics.tick(nodes, edges, width, height)
      }

      // Decay flash
      if (flashRef.current.t > 0) {
        flashRef.current.t = Math.max(0, flashRef.current.t - 0.025)
      }

      ctx.clearRect(0, 0, width, height)

      // Apply viewport transform
      ctx.save()
      ctx.translate(tx, ty)
      ctx.scale(scale, scale)

      const hovId   = hoveredNodeId
      const selId   = selectedNodeId
      const flashId = flashRef.current.id
      const flashT  = flashRef.current.t

      const neighbours = hovId ? getNeighbourIds(hovId) : null

      // ── Draw Edges ────────────────────────────────────────────────
      for (const e of edges) {
        const a = pos[e.source], b = pos[e.target]
        if (!a || !b) continue

        const isHighlighted = hovId && (e.source === hovId || e.target === hovId)
        const isSelected    = selId && (e.source === selId || e.target === selId)
        const isDimmed      = hovId && !isHighlighted

        drawEdge(
          ctx, a.x, a.y, b.x, b.y,
          EDGE_COLORS[e.type] ?? '#5E7A98',
          isHighlighted || isSelected ? 2.2 : 1.2,
          isDimmed ? 0.06 : isHighlighted ? 0.9 : isSelected ? 0.7 : 0.35
        )
      }

      // ── Draw Nodes ────────────────────────────────────────────────
      for (const n of nodes) {
        const p = pos[n.id]
        if (!p) continue

        const r       = NODE_RADIUS[n.type] ?? 8
        const color   = NODE_COLORS[n.type] ?? '#8B949E'
        const isHov   = n.id === hovId
        const isSel   = n.id === selId
        const isFlash = n.id === flashId && flashT > 0
        const isDim   = hovId && !isHov && !(neighbours && neighbours.has(n.id))
        const opacity = isDim ? 0.2 : 1.0

        const drawR = r * (isHov ? 1.35 : isSel ? 1.2 : 1.0)

        // Glow halo
        const glowR = drawR * 2.8
        const grad  = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowR)
        grad.addColorStop(0, color + (isDim ? '08' : isHov || isSel ? '40' : '20'))
        grad.addColorStop(1, 'transparent')
        ctx.beginPath()
        ctx.arc(p.x, p.y, glowR, 0, 2 * Math.PI)
        ctx.fillStyle = grad
        ctx.globalAlpha = opacity
        ctx.fill()

        // Flash ring (search highlight)
        if (isFlash) {
          const flashRing = drawR + flashT * 22
          ctx.beginPath()
          ctx.arc(p.x, p.y, flashRing, 0, 2 * Math.PI)
          ctx.strokeStyle = color
          ctx.lineWidth   = 2
          ctx.globalAlpha = flashT * 0.8
          ctx.stroke()
        }

        // Node shape fill
        ctx.globalAlpha = opacity
        drawNodeShape(ctx, n.type, p.x, p.y, drawR)
        ctx.fillStyle   = color
        ctx.fill()

        // Border
        ctx.strokeStyle = isSel
          ? 'rgba(255,255,255,0.9)'
          : isHov
          ? 'rgba(255,255,255,0.6)'
          : 'rgba(255,255,255,0.18)'
        ctx.lineWidth = isSel ? 2.5 : 1.2
        ctx.stroke()

        // Selected ring
        if (isSel) {
          ctx.beginPath()
          ctx.arc(p.x, p.y, drawR + 5, 0, 2 * Math.PI)
          ctx.strokeStyle = color + 'aa'
          ctx.lineWidth   = 1.5
          ctx.stroke()
        }

        // Label
        const lbl = n.label.length > 14 ? n.label.slice(0, 13) + '…' : n.label
        ctx.globalAlpha = isDim ? 0.15 : isHov ? 1 : 0.75
        ctx.fillStyle   = '#D2E4F6'
        ctx.font        = `${isHov || isSel ? 600 : 400} 9px "DM Sans", sans-serif`
        ctx.textAlign   = 'center'
        ctx.fillText(lbl, p.x, p.y + drawR + 12)

        ctx.globalAlpha = 1
      }

      ctx.restore()
      physics.animRef.current = requestAnimationFrame(render)
    }

    physics.animRef.current = requestAnimationFrame(render)
    return () => {
      if (physics.animRef.current) cancelAnimationFrame(physics.animRef.current)
    }
  }, [nodes, edges, width, height, hoveredNodeId, selectedNodeId, physics])

  // ── Mouse events ─────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    function onMouseMove(e) {
      const rect = canvas.getBoundingClientRect()
      const sx   = e.clientX - rect.left
      const sy   = e.clientY - rect.top

      // Drag: pan viewport
      if (dragRef.current.active && !dragRef.current.nodeId) {
        viewRef.current.tx += e.clientX - dragRef.current.lastX
        viewRef.current.ty += e.clientY - dragRef.current.lastY
        dragRef.current.lastX = e.clientX
        dragRef.current.lastY = e.clientY
        return
      }

      // Drag: move node
      if (dragRef.current.active && dragRef.current.nodeId) {
        const pos = physics.posRef.current[dragRef.current.nodeId]
        if (pos) {
          const { x, y } = screenToPhysics(sx, sy)
          pos.x = x; pos.y = y; pos.vx = 0; pos.vy = 0
        }
        return
      }

      const hit = hitTest(sx, sy)
      canvas.style.cursor = hit ? 'pointer' : 'grab'
      onNodeHover?.(hit ?? null)
    }

    function onMouseDown(e) {
      const rect = canvas.getBoundingClientRect()
      const sx   = e.clientX - rect.left, sy = e.clientY - rect.top
      const hit  = hitTest(sx, sy)
      dragRef.current = {
        active: true,
        nodeId: hit ? hit.id : null,
        lastX:  e.clientX,
        lastY:  e.clientY,
      }
    }

    function onMouseUp(e) {
      const rect = canvas.getBoundingClientRect()
      const sx   = e.clientX - rect.left, sy = e.clientY - rect.top
      const hit  = hitTest(sx, sy)
      const wasDrag = Math.abs(e.clientX - dragRef.current.lastX) > 4 ||
                      Math.abs(e.clientY - dragRef.current.lastY) > 4
      if (hit && !wasDrag) onNodeClick?.(hit)
      dragRef.current.active = false
    }

    function onWheel(e) {
      e.preventDefault()
      const rect   = canvas.getBoundingClientRect()
      const mx     = e.clientX - rect.left
      const my     = e.clientY - rect.top
      const factor = e.deltaY < 0 ? 1.1 : 0.9
      const { tx, ty, scale } = viewRef.current
      const newScale = Math.min(4, Math.max(0.2, scale * factor))
      viewRef.current.scale = newScale
      viewRef.current.tx    = mx - (mx - tx) * (newScale / scale)
      viewRef.current.ty    = my - (my - ty) * (newScale / scale)
    }

    canvas.addEventListener('mousemove', onMouseMove)
    canvas.addEventListener('mousedown',  onMouseDown)
    canvas.addEventListener('mouseup',    onMouseUp)
    canvas.addEventListener('wheel',      onWheel, { passive: false })

    return () => {
      canvas.removeEventListener('mousemove', onMouseMove)
      canvas.removeEventListener('mousedown',  onMouseDown)
      canvas.removeEventListener('mouseup',    onMouseUp)
      canvas.removeEventListener('wheel',      onWheel)
    }
  }, [nodes, edges, physics, onNodeClick, onNodeHover])

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      style={{ background: '#030810', borderRadius: 12, display: 'block', cursor: 'grab' }}
    />
  )
})

export default GraphCanvas
