/**
 * GraphLegend.jsx
 * ===============
 * Floating legend overlay positioned inside the graph canvas area.
 *
 * ARCHITECTURAL DECISION:
 * This is a pure display component — zero state, zero props beyond config.
 * It renders the 5 node types with their colors and shapes, and optionally
 * the edge types. Positioned via CSS absolute so it floats over the canvas.
 */
import { NODE_COLORS, EDGE_COLORS } from './GraphCanvas'

const NODE_SHAPES = {
  Supplier:         '●',    // circle
  Manufacturer:     '⬠',   // pentagon
  Component:        '◆',   // diamond
  GeographicRegion: '■',   // square
  RiskEvent:        '▲',   // triangle
}

const LABELS = {
  Supplier:         'Supplier',
  Manufacturer:     'Manufacturer',
  Component:        'Component',
  GeographicRegion: 'Region',
  RiskEvent:        'Risk Event',
}

export default function GraphLegend() {
  return (
    <div style={{
      position: 'absolute', bottom: 16, left: 16,
      background: 'rgba(6,14,30,0.88)',
      backdropFilter: 'blur(12px)',
      border: '1px solid rgba(255,255,255,0.08)',
      borderRadius: 10,
      padding: '12px 16px',
      zIndex: 20,
      minWidth: 140,
    }}>
      {/* Section: Nodes */}
      <div style={{
        fontSize: '0.58rem', fontFamily: '"JetBrains Mono", monospace',
        color: '#32485E', letterSpacing: '0.12em', textTransform: 'uppercase',
        marginBottom: 8,
      }}>Nodes</div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        {Object.entries(NODE_COLORS).map(([type, color]) => (
          <div key={type} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ color, fontSize: '0.7rem', width: 12, textAlign: 'center' }}>
              {NODE_SHAPES[type]}
            </span>
            <span style={{
              fontSize: '0.72rem', color: '#8B949E',
              fontFamily: '"DM Sans", sans-serif',
            }}>{LABELS[type]}</span>
          </div>
        ))}
      </div>

      {/* Divider */}
      <div style={{ height: 1, background: 'rgba(255,255,255,0.06)', margin: '10px 0' }} />

      {/* Section: Edges */}
      <div style={{
        fontSize: '0.58rem', fontFamily: '"JetBrains Mono", monospace',
        color: '#32485E', letterSpacing: '0.12em', textTransform: 'uppercase',
        marginBottom: 8,
      }}>Edges</div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        {Object.entries(EDGE_COLORS).map(([type, color]) => (
          <div key={type} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 14, height: 2, background: color, borderRadius: 1 }} />
            <span style={{
              fontSize: '0.65rem', color: '#5E7A98',
              fontFamily: '"JetBrains Mono", monospace', letterSpacing: '0.03em',
            }}>{type}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
