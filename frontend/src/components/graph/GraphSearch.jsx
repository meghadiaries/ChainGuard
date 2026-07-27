/**
 * GraphSearch.jsx
 * ===============
 * Search bar with fuzzy autocomplete for graph nodes.
 *
 * ARCHITECTURAL DECISION:
 * This component is fully self-contained. It owns:
 *   - query string state
 *   - filtered suggestions state
 *   - open/closed dropdown state
 *   - keyboard navigation index state
 *
 * It only bubbles ONE event upward: onSelect(node)
 * The parent (GraphView) uses this to call canvasRef.current.panToNode(id)
 *
 * FUZZY MATCHING ALGORITHM:
 * We don't pull in a library like fuse.js — the dataset is tiny (<50 nodes).
 * Instead we use a simple scoring function:
 *   1. Exact prefix match → highest score
 *   2. Contains substring → medium score
 *   3. Character-by-character fuzzy → low score (but still surfaces results)
 * This runs in O(n*m) where n=nodes, m=query length — trivial for <50 nodes.
 */
import { useState, useRef, useEffect } from 'react'
import { Search, X } from 'lucide-react'
import { NODE_COLORS } from './GraphCanvas'

// ── Fuzzy scoring ──────────────────────────────────────────────────────────
function fuzzyScore(query, target) {
  const q = query.toLowerCase()
  const t = target.toLowerCase()

  // Exact prefix → best
  if (t.startsWith(q)) return 100

  // Contains substring → good
  if (t.includes(q)) return 70

  // Character-order match (fuzzy) → acceptable
  let qi = 0
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) qi++
  }
  if (qi === q.length) return 40

  return 0  // no match
}

export default function GraphSearch({ allNodes, onSelect }) {
  const [query, setQuery]     = useState('')
  const [isOpen, setIsOpen]   = useState(false)
  const [activeIdx, setActiveIdx] = useState(0)
  const inputRef = useRef(null)

  // Filter and score
  const suggestions = query.length >= 1
    ? (allNodes ?? [])
        .map(n => ({ ...n, score: fuzzyScore(query, n.name ?? '') }))
        .filter(n => n.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 8)
    : []

  // Reset active index when suggestions change
  useEffect(() => setActiveIdx(0), [query])

  function handleSelect(node) {
    onSelect?.(node)
    setQuery('')
    setIsOpen(false)
    inputRef.current?.blur()
  }

  function handleKeyDown(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIdx(i => Math.min(i + 1, suggestions.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIdx(i => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && suggestions[activeIdx]) {
      e.preventDefault()
      handleSelect(suggestions[activeIdx])
    } else if (e.key === 'Escape') {
      setIsOpen(false)
      inputRef.current?.blur()
    }
  }

  return (
    <div style={{ position: 'relative', width: 280 }}>
      {/* Search input */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8,
        background: '#0A1628',
        border: `1px solid ${isOpen && suggestions.length ? 'rgba(200,128,26,0.35)' : 'rgba(255,255,255,0.08)'}`,
        borderRadius: 10, padding: '7px 12px',
        transition: 'border-color 0.2s',
      }}>
        <Search size={13} color="#32485E" />
        <input
          ref={inputRef}
          type="text"
          placeholder="Search nodes…"
          value={query}
          onChange={e => { setQuery(e.target.value); setIsOpen(true) }}
          onFocus={() => setIsOpen(true)}
          onBlur={() => setTimeout(() => setIsOpen(false), 200)}
          onKeyDown={handleKeyDown}
          style={{
            background: 'transparent', border: 'none', outline: 'none',
            color: '#D2E4F6', fontSize: '0.8rem', fontFamily: '"DM Sans", sans-serif',
            width: '100%', padding: 0,
          }}
        />
        {query && (
          <button onClick={() => { setQuery(''); setIsOpen(false) }}
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex' }}>
            <X size={12} color="#32485E" />
          </button>
        )}
      </div>

      {/* Dropdown */}
      {isOpen && suggestions.length > 0 && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, right: 0,
          marginTop: 4, zIndex: 60,
          background: '#0A1628',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: 10, overflow: 'hidden',
          boxShadow: '0 12px 40px rgba(0,0,0,0.5)',
        }}>
          {suggestions.map((node, i) => {
            const color = NODE_COLORS[node.label] ?? '#8B949E'
            const isActive = i === activeIdx
            return (
              <div
                key={node.id}
                onMouseDown={() => handleSelect(node)}
                onMouseEnter={() => setActiveIdx(i)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '8px 14px',
                  background: isActive ? 'rgba(255,255,255,0.04)' : 'transparent',
                  cursor: 'pointer',
                  transition: 'background 0.1s',
                  borderBottom: i < suggestions.length - 1 ? '1px solid rgba(255,255,255,0.04)' : 'none',
                }}
              >
                <div style={{
                  width: 8, height: 8, borderRadius: '50%',
                  background: color, flexShrink: 0,
                }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{
                    fontSize: '0.82rem', color: '#D2E4F6',
                    fontFamily: '"DM Sans", sans-serif',
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }}>{node.name}</div>
                </div>
                <span style={{
                  fontSize: '0.6rem', fontFamily: '"JetBrains Mono", monospace',
                  color: '#32485E', letterSpacing: '0.06em',
                }}>{node.label}</span>
              </div>
            )
          })}
        </div>
      )}

      {/* No results */}
      {isOpen && query.length >= 2 && suggestions.length === 0 && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, right: 0,
          marginTop: 4, zIndex: 60,
          background: '#0A1628', border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: 10, padding: '12px 14px',
          boxShadow: '0 12px 40px rgba(0,0,0,0.5)',
        }}>
          <span style={{ fontSize: '0.78rem', color: '#32485E', fontFamily: '"DM Sans", sans-serif' }}>
            No nodes matching "{query}"
          </span>
        </div>
      )}
    </div>
  )
}
