/**
 * GraphControls.jsx
 * =================
 * Floating toolbar for graph viewport and physics controls.
 *
 * ARCHITECTURAL DECISION:
 * This component receives a ref to GraphCanvas and calls its imperative
 * methods directly (zoomIn, zoomOut, fitGraph, etc.).
 * It also receives physics pause/resume callbacks from the physics hook.
 *
 * We avoid prop-drilling by having GraphView pass the canvasRef directly.
 * The controls component doesn't know anything about physics internals —
 * it just calls the methods the canvas and physics hook expose.
 */
import {
  ZoomIn, ZoomOut, Maximize2, RotateCcw,
  Pause, Play, Crosshair,
} from 'lucide-react'

function ToolButton({ icon: Icon, label, onClick, active, danger }) {
  return (
    <button
      onClick={onClick}
      title={label}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        width: 32, height: 32, borderRadius: 8,
        background: active ? 'rgba(200,128,26,0.15)' : 'rgba(255,255,255,0.04)',
        border: `1px solid ${active ? 'rgba(200,128,26,0.3)' : danger ? 'rgba(239,68,68,0.2)' : 'rgba(255,255,255,0.08)'}`,
        cursor: 'pointer',
        color: active ? '#C8801A' : danger ? '#EF4444' : '#5E7A98',
        transition: 'all 0.15s ease',
      }}
      onMouseEnter={e => {
        e.currentTarget.style.background = active
          ? 'rgba(200,128,26,0.2)'
          : 'rgba(255,255,255,0.07)'
        e.currentTarget.style.color = active ? '#E09030' : '#8B949E'
      }}
      onMouseLeave={e => {
        e.currentTarget.style.background = active
          ? 'rgba(200,128,26,0.15)'
          : 'rgba(255,255,255,0.04)'
        e.currentTarget.style.color = active ? '#C8801A' : danger ? '#EF4444' : '#5E7A98'
      }}
    >
      <Icon size={14} />
    </button>
  )
}

export default function GraphControls({ canvasRef, isPaused, onPause, onResume }) {
  return (
    <div style={{
      position: 'absolute', top: 16, right: 16,
      display: 'flex', flexDirection: 'column', gap: 4,
      background: 'rgba(6,14,30,0.88)',
      backdropFilter: 'blur(12px)',
      border: '1px solid rgba(255,255,255,0.08)',
      borderRadius: 10,
      padding: 6,
      zIndex: 20,
    }}>
      <ToolButton icon={ZoomIn}      label="Zoom In"        onClick={() => canvasRef.current?.zoomIn()} />
      <ToolButton icon={ZoomOut}     label="Zoom Out"       onClick={() => canvasRef.current?.zoomOut()} />
      <ToolButton icon={Maximize2}   label="Fit Graph"      onClick={() => canvasRef.current?.fitGraph()} />
      <ToolButton icon={Crosshair}   label="Center"         onClick={() => canvasRef.current?.centerGraph()} />

      {/* Divider */}
      <div style={{ height: 1, background: 'rgba(255,255,255,0.06)', margin: '2px 0' }} />

      <ToolButton
        icon={isPaused ? Play : Pause}
        label={isPaused ? 'Resume Physics' : 'Pause Physics'}
        onClick={isPaused ? onResume : onPause}
        active={isPaused}
      />
      <ToolButton
        icon={RotateCcw}
        label="Reset Layout"
        onClick={() => canvasRef.current?.resetPhysics()}
        danger
      />
    </div>
  )
}
