import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { runCypher } from '../hooks/useApi'
import { Terminal, Play, ChevronRight, AlertCircle, CheckCircle2 } from 'lucide-react'

const PRESETS = [
  {
    label: 'All nodes by label',
    cypher: 'MATCH (n) RETURN labels(n)[0] AS label, n.name AS name LIMIT 30',
  },
  {
    label: 'Sole-source suppliers (SPOFs)',
    cypher: `MATCH (s:Supplier)-[r:SUPPLIES_TO]->(m:Manufacturer)
WHERE r.is_sole_source = true
RETURN s.name AS supplier, s.risk_score, r.component, m.name AS manufacturer`,
  },
  {
    label: '3-hop cascade from TSMC',
    cypher: `MATCH (s:Supplier {name: 'TSMC'})-[:PRODUCES]->(c:Component)
MATCH path = (c)-[:DEPENDS_ON*0..3]->(upstream:Component)
RETURN s.name AS trigger, [n IN nodes(path) | n.name] AS cascade_chain
LIMIT 20`,
  },
  {
    label: 'No-alternative suppliers',
    cypher: `MATCH (s:Supplier)-[p:PRODUCES]->(c:Component)
WHERE p.alternative_sources = 0
RETURN s.name AS sole_supplier, c.name AS component,
       c.criticality, s.risk_score
ORDER BY s.risk_score DESC`,
  },
  {
    label: 'Active risk impacts',
    cypher: `MATCH (s:Supplier)-[r:AFFECTED_BY]->(e:RiskEvent)
WHERE e.is_ongoing = true AND r.is_currently_active = true
RETURN e.name AS event, e.severity, s.name AS supplier,
       r.production_impact_percentage AS impact_pct,
       r.estimated_recovery_days AS recovery_days
ORDER BY r.production_impact_percentage DESC`,
  },
]

function ResultTable({ rows }) {
  if (!rows?.length) return (
    <div className="px-6 py-8 text-center font-body text-fg-muted text-sm">
      Query returned no results.
    </div>
  )
  const cols = Object.keys(rows[0])
  return (
    <div className="overflow-x-auto">
      <table className="cg-table">
        <thead>
          <tr>{cols.map(c => <th key={c}>{c}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {cols.map(c => {
                const val = row[c]
                const display = Array.isArray(val) ? val.join(', ') : val == null ? '—' : String(val)
                return (
                  <td key={c} className="max-w-xs truncate" title={display}>
                    {display}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function CypherExplorer() {
  const [query,   setQuery]   = useState(PRESETS[0].cypher)
  const [results, setResults] = useState(null)
  const [status,  setStatus]  = useState(null)   // 'ok' | 'error' | 'loading'
  const [errMsg,  setErrMsg]  = useState('')

  async function execute() {
    if (!query.trim()) return
    setStatus('loading')
    setResults(null)
    setErrMsg('')
    try {
      const rows = await runCypher(query)
      setResults(rows)
      setStatus('ok')
    } catch (e) {
      setErrMsg(e.message)
      setStatus('error')
    }
  }

  function handleKeyDown(e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') execute()
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }} className="space-y-6 max-w-4xl">

      {/* Header */}
      <div>
        <h1 className="font-display text-fg-primary font-bold text-3xl tracking-tight mb-1">
          Cypher Explorer
        </h1>
        <p className="font-body text-fg-secondary text-sm">
          Run read-only queries against the Neo4j graph · Phase 3 will generate these from natural language
        </p>
      </div>

      {/* Editor card */}
      <div className="rounded-xl overflow-hidden"
        style={{ background: '#0A1628', border: '1px solid rgba(255,255,255,0.07)' }}>

        {/* Toolbar */}
        <div className="px-5 py-3 flex items-center gap-3"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.05)', background: '#060E1E' }}>
          <Terminal size={13} color="#C8801A" />
          <span className="font-mono text-fg-muted text-[0.65rem] tracking-[0.08em] uppercase">
            Cypher Query
          </span>
          <span className="ml-auto font-mono text-fg-muted text-[0.6rem]">
            Ctrl + Enter to run
          </span>
        </div>

        {/* Presets */}
        <div className="px-5 pt-4 pb-2 flex flex-wrap gap-2">
          {PRESETS.map(p => (
            <button key={p.label}
              onClick={() => { setQuery(p.cypher); setResults(null); setStatus(null) }}
              className="font-mono text-[0.62rem] tracking-[0.04em] px-2.5 py-1 rounded-md transition-all duration-150"
              style={{
                background: query === p.cypher ? 'rgba(200,128,26,0.12)' : 'rgba(255,255,255,0.04)',
                border: `1px solid ${query === p.cypher ? 'rgba(200,128,26,0.3)' : 'rgba(255,255,255,0.07)'}`,
                color: query === p.cypher ? '#C8801A' : '#5E7A98',
              }}>
              <ChevronRight size={9} className="inline mr-1 -mt-px" />
              {p.label}
            </button>
          ))}
        </div>

        {/* Textarea */}
        <div className="px-5 pb-4">
          <textarea
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={6}
            spellCheck={false}
            className="font-mono text-sm leading-relaxed"
            style={{
              background: '#060E1E',
              color: '#D2E4F6',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: 8,
              padding: '12px 16px',
              width: '100%',
              resize: 'vertical',
              minHeight: 120,
            }}
            placeholder="MATCH (n) RETURN n LIMIT 10"
            aria-label="Cypher query input"
          />
        </div>

        {/* Run button */}
        <div className="px-5 pb-5 flex items-center gap-4">
          <motion.button
            onClick={execute}
            disabled={status === 'loading' || !query.trim()}
            className="flex items-center gap-2 font-body font-medium text-sm px-5 py-2.5 rounded-lg transition-all duration-150"
            style={{
              background: 'linear-gradient(135deg, #C8801A, #A06010)',
              color: '#fff',
              opacity: (!query.trim() || status === 'loading') ? 0.5 : 1,
              cursor: (!query.trim() || status === 'loading') ? 'not-allowed' : 'pointer',
            }}
            whileHover={query.trim() && status !== 'loading' ? { scale: 1.02 } : {}}
            whileTap={query.trim() && status !== 'loading'  ? { scale: 0.98 } : {}}
          >
            <Play size={13} strokeWidth={2.5} />
            {status === 'loading' ? 'Running…' : 'Run Query'}
          </motion.button>

          <span className="font-mono text-fg-muted text-[0.62rem]">
            Read-only · CREATE / DELETE / SET are blocked
          </span>
        </div>
      </div>

      {/* Results */}
      <AnimatePresence mode="wait">
        {status === 'error' && (
          <motion.div
            key="error"
            initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="rounded-xl px-5 py-4 flex items-start gap-3"
            style={{ background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.18)' }}
          >
            <AlertCircle size={15} color="#EF4444" className="mt-0.5 flex-shrink-0" />
            <div>
              <div className="font-body text-sm font-medium" style={{ color: '#EF4444' }}>Query Error</div>
              <div className="font-mono text-xs mt-1 text-fg-secondary">{errMsg}</div>
            </div>
          </motion.div>
        )}

        {status === 'ok' && results && (
          <motion.div
            key="results"
            initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="rounded-xl overflow-hidden"
            style={{ background: '#0A1628', border: '1px solid rgba(255,255,255,0.07)' }}
          >
            <div className="px-5 py-3 flex items-center gap-2"
              style={{ borderBottom: '1px solid rgba(255,255,255,0.05)', background: '#060E1E' }}>
              <CheckCircle2 size={13} color="#22C55E" />
              <span className="font-mono text-[0.65rem] tracking-[0.06em]" style={{ color: '#22C55E' }}>
                {results.length} {results.length === 1 ? 'row' : 'rows'} returned
              </span>
            </div>
            <ResultTable rows={results} />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
