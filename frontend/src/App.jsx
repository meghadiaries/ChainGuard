import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import GraphView from './pages/GraphView'
import RiskDashboard from './pages/RiskDashboard'
import Inventory from './pages/Inventory'
import CypherExplorer from './pages/CypherExplorer'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard"      element={<Dashboard />} />
          <Route path="graph"          element={<GraphView />} />
          <Route path="risk"           element={<RiskDashboard />} />
          <Route path="inventory"      element={<Inventory />} />
          <Route path="explorer"       element={<CypherExplorer />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
