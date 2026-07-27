/**
 * useGraphPhysics.js
 * ==================
 * Extracts the entire force-directed simulation into a custom hook.
 *
 * ARCHITECTURAL DECISION:
 * Physics is *logic*, not *UI*. By isolating it here:
 *   1. GraphCanvas stays a pure renderer — it only reads positions.
 *   2. We can pause/resume/reset physics from a toolbar without touching the canvas.
 *   3. The physics state (positions, velocities) lives in a ref, not React state,
 *      so it never triggers unnecessary re-renders inside the animation loop.
 *
 * Returns:
 *   posRef    — ref to { [nodeId]: { x, y, vx, vy } }
 *   isPaused  — boolean state
 *   pause()   — stop the animation frame loop
 *   resume()  — restart the animation frame loop
 *   reset(nodes, w, h) — reinitialise all positions randomly
 *   tick      — the raw tick function (called by GraphCanvas each frame)
 */
import { useRef, useState, useCallback, useEffect } from 'react'

export default function useGraphPhysics() {
  const posRef    = useRef({})
  const animRef   = useRef(null)
  const [isPaused, setIsPaused] = useState(false)

  // ── Reset positions (called when nodes change or user clicks "Reset") ──
  const reset = useCallback((nodes, W, H) => {
    const pos = {}
    nodes.forEach((n, i) => {
      const angle = (i / nodes.length) * 2 * Math.PI
      const r = Math.min(W, H) * 0.30
      pos[n.id] = {
        x:  W / 2 + r * Math.cos(angle) + (Math.random() - 0.5) * 60,
        y:  H / 2 + r * Math.sin(angle) + (Math.random() - 0.5) * 60,
        vx: 0,
        vy: 0,
      }
    })
    posRef.current = pos
  }, [])

  // ── One simulation tick — called by requestAnimationFrame in GraphCanvas ──
  const tick = useCallback((nodes, edges, W, H) => {
    const pos   = posRef.current
    const alpha = 0.06   // global force damping factor

    // 1. Node-node repulsion (Coulomb's Law approximation)
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = pos[nodes[i].id], b = pos[nodes[j].id]
        if (!a || !b) continue
        const dx = a.x - b.x, dy = a.y - b.y
        const dist = Math.sqrt(dx * dx + dy * dy) || 1
        const force = (150 * 150) / (dist * dist) * alpha
        a.vx += (dx / dist) * force
        a.vy += (dy / dist) * force
        b.vx -= (dx / dist) * force
        b.vy -= (dy / dist) * force
      }
    }

    // 2. Edge spring attraction (Hooke's Law)
    const REST_LEN = 130
    for (const e of edges) {
      const a = pos[e.source], b = pos[e.target]
      if (!a || !b) continue
      const dx    = b.x - a.x, dy = b.y - a.y
      const dist  = Math.sqrt(dx * dx + dy * dy) || 1
      const force = (dist - REST_LEN) * 0.012 * alpha
      a.vx += (dx / dist) * force
      a.vy += (dy / dist) * force
      b.vx -= (dx / dist) * force
      b.vy -= (dy / dist) * force
    }

    // 3. Center gravity — prevents graph from drifting off-screen
    for (const n of nodes) {
      const p = pos[n.id]
      if (!p) continue
      p.vx += (W / 2 - p.x) * 0.0008
      p.vy += (H / 2 - p.y) * 0.0008
      // Velocity damping (friction)
      p.vx *= 0.82
      p.vy *= 0.82
      // Clamp to canvas bounds with padding
      p.x = Math.max(28, Math.min(W - 28, p.x + p.vx))
      p.y = Math.max(28, Math.min(H - 28, p.y + p.vy))
    }
  }, [])

  const pause  = useCallback(() => setIsPaused(true),  [])
  const resume = useCallback(() => setIsPaused(false), [])

  // Cleanup animation frame on unmount
  useEffect(() => () => {
    if (animRef.current) cancelAnimationFrame(animRef.current)
  }, [])

  return { posRef, animRef, isPaused, pause, resume, reset, tick }
}
