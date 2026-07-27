/**
 * NodeDrawer.jsx
 * ==============
 * Right-side slide-in panel showing full details of a clicked node.
 *
 * ARCHITECTURAL DECISION:
 * The drawer owns its own data fetching (useNodeDetail).
 * When the parent sets selectedNode, this component fires the API call.
 * This keeps GraphView thin — it only passes the node object down,
 * not the full detail data.
 *
 * Animation: CSS transform translateX(0) ↔ translateX(100%).
 * Using CSS transitions instead of framer-motion here because:
 *   - The drawer is outside the canvas, so it won't interfere with animation loops.
 *   - CSS transitions have zero JS overhead — they run on the compositor thread.
 */
import { useEffect } from 'react'
import { X, ArrowUpRight, ArrowDownLeft, AlertTriangle, Loader2 } from 'lucide-react'
import { useNodeDetail } from '../../hooks/useApi'
import { NODE_COLORS } from './GraphCanvas'

// ── Property renderers ────────────────────────────────────────────────────

function PropBadge({ label, value, color }) {
  if (value === null || value === undefined || value === '') return null
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <span style={{
        fontSize: '0.62rem', fontFamily: '"JetBrains Mono", monospace',
        color: '#32485E', letterSpacing: '0.08em', textTransform: 'uppercase'
      }}>{label}</span>
      <span style={{
        fontSize: '0.72rem', fontFamily: '"JetBrains Mono", monospace',
        background: color ? color + '18' : 'rgba(255,255,255,0.06)',
        border: `1px solid ${color ? color + '35' : 'rgba(255,255,255,0.1)'}`,
        color: color ?? '#D2E4F6',
        padding: '1px 8px', borderRadius: 20,
      }}>{String(value)}</span>
    </div>
  )
}

function RiskScoreBadge({ score }) {
  if (score == null) return null
  const pct   = Math.round(score * 100)
  const color = score >= 0.8 ? '#EF4444' : score >= 0.6 ? '#F97316' : score >= 0.3 ? '#C8801A' : '#22C55E'
  return (
    <div>
      <div style={{
        fontSize: '0.62rem', fontFamily: '"JetBrains Mono", monospace',
        color: '#32485E', letterSpacing: '0.08em', textTransform: 'uppercase',
        marginBottom: 4,
      }}>Risk Score</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{
          flex: 1, height: 5, background: 'rgba(255,255,255,0.06)',
          borderRadius: 10, overflow: 'hidden',
        }}>
          <div style={{
            width: `${pct}%`, height: '100%',
            background: `linear-gradient(90deg, ${color}88, ${color})`,
            borderRadius: 10,
            transition: 'width 0.6s ease',
          }} />
        </div>
        <span style={{ fontSize: '0.78rem', fontFamily: '"JetBrains Mono", monospace', color }}>{pct}%</span>
      </div>
    </div>
  )
}

function SeverityBadge({ severity }) {
  if (!severity) return null
  const map = { CRITICAL: '#EF4444', HIGH: '#F97316', MEDIUM: '#C8801A', LOW: '#22C55E' }
  const color = map[severity] ?? '#5E7A98'
  return <PropBadge label="Severity" value={severity} color={color} />
}

function CriticalityBadge({ criticality }) {
  if (!criticality) return null
  const map = { CRITICAL: '#EF4444', HIGH: '#F97316', MEDIUM: '#60A5FA', LOW: '#22C55E' }
  const color = map[criticality] ?? '#5E7A98'
  return <PropBadge label="Criticality" value={criticality} color={color} />
}

// ── Smart property grid — renders the right badges per node type ──────────
function NodePropertyGrid({ label: nodeLabel, props }) {
  if (!props) return null
  const p = props

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {p.risk_score != null   && <RiskScoreBadge score={p.risk_score} />}
      {p.criticality          && <CriticalityBadge criticality={p.criticality} />}
      {p.severity             && <SeverityBadge severity={p.severity} />}
      {p.country              && <PropBadge label="Country" value={p.country} />}
      {p.tier != null         && <PropBadge label="Tier" value={`Tier ${p.tier}`} color="#60A5FA" />}
      {p.lead_time_days != null && <PropBadge label="Lead Time" value={`${p.lead_time_days} days`} />}
      {p.has_substitute != null && (
        <PropBadge
          label="Substitute"
          value={p.has_substitute ? 'Available' : 'None'}
          color={p.has_substitute ? '#22C55E' : '#EF4444'}
        />
      )}
      {p.event_type           && <PropBadge label="Event Type" value={p.event_type} color="#A78BFA" />}
      {p.is_ongoing != null   && (
        <PropBadge
          label="Status"
          value={p.is_ongoing ? 'Ongoing' : 'Resolved'}
          color={p.is_ongoing ? '#EF4444' : '#22C55E'}
        />
      )}
      {p.employee_count != null && <PropBadge label="Employees" value={p.employee_count.toLocaleString()} />}
      {p.category             && <PropBadge label="Category" value={p.category} />}
      {p.unit_cost_usd != null && <PropBadge label="Unit Cost" value={`$${p.unit_cost_usd}`} />}

      {/* Capabilities array */}
      {Array.isArray(p.capabilities) && p.capabilities.length > 0 && (
        <div>
          <div style={{
            fontSize: '0.62rem', fontFamily: '"JetBrains Mono", monospace',
            color: '#32485E', letterSpacing: '0.08em', textTransform: 'uppercase',
            marginBottom: 5,
          }}>Capabilities</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {p.capabilities.map(cap => (
              <span key={cap} style={{
                fontSize: '0.7rem', fontFamily: '"JetBrains Mono", monospace',
                background: 'rgba(96,165,250,0.1)', border: '1px solid rgba(96,165,250,0.2)',
                color: '#60A5FA', padding: '2px 8px', borderRadius: 20,
              }}>{cap}</span>
            ))}
          </div>
        </div>
      )}

      {/* Risk factors array */}
      {Array.isArray(p.risk_factors) && p.risk_factors.length > 0 && (
        <div>
          <div style={{
            fontSize: '0.62rem', fontFamily: '"JetBrains Mono", monospace',
            color: '#32485E', letterSpacing: '0.08em', textTransform: 'uppercase',
            marginBottom: 5,
          }}>Risk Factors</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {p.risk_factors.map(rf => (
              <span key={rf} style={{
                fontSize: '0.7rem', fontFamily: '"JetBrains Mono", monospace',
                background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)',
                color: '#EF4444', padding: '2px 8px', borderRadius: 20,
              }}>{rf}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Relationship group ─────────────────────────────────────────────────────
const EDGE_COLORS_MAP = {
  SUPPLIES_TO: '#60A5FA', PRODUCES: '#C8801A',
  DEPENDS_ON: '#A78BFA', LOCATED_IN: '#5E7A98', AFFECTED_BY: '#EF4444',
}

function RelGroup({ group, direction }) {
  const color = EDGE_COLORS_MAP[group.rel_type] ?? '#5E7A98'
  const Icon  = direction === 'out' ? ArrowUpRight : ArrowDownLeft
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
        <Icon size={11} color={color} />
        <span style={{
          fontSize: '0.65rem', fontFamily: '"JetBrains Mono", monospace',
          color, letterSpacing: '0.06em',
        }}>{group.rel_type}</span>
        <span style={{
          fontSize: '0.6rem', background: color + '18', border: `1px solid ${color}30`,
          color, padding: '1px 6px', borderRadius: 20, fontFamily: '"JetBrains Mono", monospace',
        }}>{group.count}</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        {group.nodes.map(n => (
          <div key={`${n.id}-${group.rel_type}`} style={{
            display: 'flex', alignItems: 'center', gap: 6,
            padding: '4px 8px', borderRadius: 6,
            background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)',
          }}>
            <div style={{
              width: 7, height: 7, borderRadius: '50%', flexShrink: 0,
              background: NODE_COLORS[n.label] ?? '#8B949E',
            }} />
            <span style={{ fontSize: '0.78rem', color: '#D2E4F6' }}>{n.name}</span>
            <span style={{
              fontSize: '0.62rem', color: '#32485E', marginLeft: 'auto',
              fontFamily: '"JetBrains Mono", monospace',
            }}>{n.label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Main drawer ────────────────────────────────────────────────────────────
export default function NodeDrawer({ node, onClose }) {
  const { data, loading, error, fetch } = useNodeDetail()
  const isOpen = !!node
  const color  = node ? (NODE_COLORS[node.type] ?? '#8B949E') : '#8B949E'

  useEffect(() => {
    if (node) fetch(node.id)
    else fetch(null)
  }, [node, fetch])

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed', inset: 0, zIndex: 40,
          background: 'rgba(0,0,0,0.35)',
          opacity: isOpen ? 1 : 0,
          pointerEvents: isOpen ? 'auto' : 'none',
          transition: 'opacity 0.25s ease',
        }}
      />

      {/* Drawer panel */}
      <div style={{
        position: 'fixed', top: 0, right: 0, bottom: 0,
        width: 340,
        zIndex: 50,
        background: '#060E1E',
        borderLeft: '1px solid rgba(255,255,255,0.07)',
        transform: isOpen ? 'translateX(0)' : 'translateX(100%)',
        transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        display: 'flex', flexDirection: 'column',
        overflowY: 'hidden',
      }}>

        {/* Header */}
        <div style={{
          padding: '16px 20px',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
          background: `linear-gradient(135deg, ${color}10, transparent)`,
          flexShrink: 0,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 10, height: 10, borderRadius: '50%', background: color, flexShrink: 0 }} />
              <div>
                <div style={{
                  fontSize: '0.7rem', fontFamily: '"JetBrains Mono", monospace',
                  color, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 2,
                }}>{node?.type ?? ''}</div>
                <div style={{
                  fontSize: '1rem', fontWeight: 600, color: '#D2E4F6',
                  fontFamily: '"Syne", sans-serif', lineHeight: 1.2,
                }}>{node?.label ?? ''}</div>
              </div>
            </div>
            <button onClick={onClose} style={{
              background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: 8, padding: '6px', cursor: 'pointer', color: '#5E7A98',
              display: 'flex', alignItems: 'center',
            }}>
              <X size={14} />
            </button>
          </div>

          {/* Degree pills */}
          {data && (
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <div style={{
                fontSize: '0.68rem', fontFamily: '"JetBrains Mono", monospace',
                background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
                color: '#D2E4F6', padding: '3px 10px', borderRadius: 20,
              }}>↑ {data.out_count} out</div>
              <div style={{
                fontSize: '0.68rem', fontFamily: '"JetBrains Mono", monospace',
                background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
                color: '#D2E4F6', padding: '3px 10px', borderRadius: 20,
              }}>↓ {data.in_count} in</div>
            </div>
          )}
        </div>

        {/* Body — scrollable */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px' }}>
          {loading && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#32485E', marginTop: 24 }}>
              <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
              <span style={{ fontSize: '0.8rem', fontFamily: '"DM Sans", sans-serif' }}>Loading node detail…</span>
            </div>
          )}

          {error && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#EF4444', marginTop: 24 }}>
              <AlertTriangle size={14} />
              <span style={{ fontSize: '0.8rem' }}>{error}</span>
            </div>
          )}

          {data && !loading && (
            <>
              {/* Properties */}
              <div style={{
                fontSize: '0.6rem', fontFamily: '"JetBrains Mono", monospace',
                color: '#32485E', letterSpacing: '0.12em', textTransform: 'uppercase',
                marginBottom: 10,
              }}>Properties</div>
              <NodePropertyGrid label={data.label} props={data.props} />

              {/* Outgoing relationships */}
              {data.outgoing.length > 0 && (
                <>
                  <div style={{
                    fontSize: '0.6rem', fontFamily: '"JetBrains Mono", monospace',
                    color: '#32485E', letterSpacing: '0.12em', textTransform: 'uppercase',
                    margin: '20px 0 10px',
                  }}>Outgoing Connections</div>
                  {data.outgoing.map(g => <RelGroup key={g.rel_type + '-out'} group={g} direction="out" />)}
                </>
              )}

              {/* Incoming relationships */}
              {data.incoming.length > 0 && (
                <>
                  <div style={{
                    fontSize: '0.6rem', fontFamily: '"JetBrains Mono", monospace',
                    color: '#32485E', letterSpacing: '0.12em', textTransform: 'uppercase',
                    margin: '20px 0 10px',
                  }}>Incoming Connections</div>
                  {data.incoming.map(g => <RelGroup key={g.rel_type + '-in'} group={g} direction="in" />)}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </>
  )
}
