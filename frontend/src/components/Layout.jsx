import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useHealth } from '../hooks/useApi'
import {
  LayoutDashboard, Network, ShieldAlert,
  Package, Terminal, Shield, Circle,
} from 'lucide-react'

const NAV = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Overview' },
  { to: '/graph',     icon: Network,         label: 'Network Graph' },
  { to: '/risk',      icon: ShieldAlert,     label: 'Risk Analysis' },
  { to: '/inventory', icon: Package,         label: 'Inventory' },
  { to: '/explorer',  icon: Terminal,        label: 'Cypher Explorer' },
]

const pageVariants = {
  initial: { opacity: 0, y: 10 },
  enter:   { opacity: 1, y: 0, transition: { duration: 0.25, ease: 'easeOut' } },
  exit:    { opacity: 0, y: -6, transition: { duration: 0.15, ease: 'easeIn' } },
}

export default function Layout() {
  const location = useLocation()
  const { data: health } = useHealth()
  const connected = health?.status === 'connected'

  return (
    <div className="flex min-h-screen bg-base">

      {/* ── Sidebar ──────────────────────────────── */}
      <aside className="w-56 shrink-0 flex flex-col bg-surface border-r border-border-subtle"
        style={{ borderColor: 'rgba(255,255,255,0.06)' }}>

        {/* Brand */}
        <div className="px-5 pt-6 pb-5" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{ background: 'linear-gradient(135deg, #C8801A, #A06010)' }}>
              <Shield size={15} color="#fff" strokeWidth={2.5} />
            </div>
            <div>
              <div className="font-display text-fg-primary font-bold text-[0.92rem] leading-none tracking-tight">
                ChainGuard
              </div>
              <div className="font-mono text-fg-muted text-[0.58rem] tracking-[0.1em] mt-0.5 uppercase">
                Phase 1 · v1.0
              </div>
            </div>
          </div>
        </div>

        {/* Connection pill */}
        <div className="px-5 py-3" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
          <div className="flex items-center gap-2">
            <motion.div
              className="w-1.5 h-1.5 rounded-full flex-shrink-0"
              style={{ background: connected ? '#22C55E' : '#EF4444' }}
              animate={{ opacity: connected ? [1, 0.4, 1] : 1 }}
              transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
            />
            <span className="font-mono text-[0.62rem] tracking-[0.06em]"
              style={{ color: connected ? '#22C55E' : '#EF4444' }}>
              {connected ? 'NEO4J CONNECTED' : 'DB OFFLINE'}
            </span>
          </div>
          <div className="font-mono text-fg-muted text-[0.58rem] mt-1 pl-3.5">
            bolt://neo4j:7687
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 space-y-0.5">
          <div className="font-mono text-fg-muted text-[0.58rem] tracking-[0.12em] uppercase px-3 pb-2">
            Navigation
          </div>
          {NAV.map(({ to, icon: Icon, label }) => (
            <NavLink key={to} to={to}
              className={({ isActive }) =>
                `group flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-150 ${
                  isActive
                    ? 'bg-amber-dim text-amber font-medium'
                    : 'text-fg-secondary hover:text-fg-primary hover:bg-white/[0.03]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon size={15} strokeWidth={isActive ? 2.5 : 2}
                    className="flex-shrink-0 transition-colors duration-150"
                    style={{ color: isActive ? '#C8801A' : undefined }} />
                  <span className="font-body text-[0.82rem]">{label}</span>
                  {isActive && (
                    <motion.div
                      layoutId="nav-pill"
                      className="ml-auto w-1 h-3.5 rounded-full"
                      style={{ background: '#C8801A' }}
                      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                    />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Footer */}
        <div className="px-5 pb-5 pt-4" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
          <div className="font-mono text-fg-muted text-[0.58rem] leading-relaxed">
            Neo4j 5.26 · GDS<br />
            React 18 · FastAPI
          </div>
        </div>
      </aside>

      {/* ── Main ─────────────────────────────────── */}
      <main className="flex-1 flex flex-col min-w-0 overflow-auto">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            variants={pageVariants}
            initial="initial"
            animate="enter"
            exit="exit"
            className="flex-1 p-8"
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  )
}
