import { useState, useEffect, useCallback } from 'react'

const BASE = ''  // proxied via Vite to http://api:8000

function useFetch(url, deps = []) {
  const [data, setData]     = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError]   = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(BASE + url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setData(await res.json())
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [url])

  useEffect(() => { load() }, [load, ...deps])
  return { data, loading, error, reload: load }
}

export function useHealth() {
  return useFetch('/api/health')
}

export function useStats() {
  return useFetch('/api/stats')
}

export function useGraph(rels = 'SUPPLIES_TO|PRODUCES|AFFECTED_BY') {
  return useFetch(`/api/graph?rels=${encodeURIComponent(rels)}`, [rels])
}

export function useAllNodes() {
  return useFetch('/api/graph/nodes/all')
}

/**
 * useNodeDetail — fetches on demand (not on mount).
 * Call fetch(nodeId) to load; data resets when nodeId changes.
 */
export function useNodeDetail() {
  const [data, setData]       = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState(null)

  const fetch = useCallback(async (nodeId) => {
    if (nodeId == null) { setData(null); return }
    setLoading(true); setError(null); setData(null)
    try {
      const res = await window.fetch(`/api/graph/node/${nodeId}`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setData(await res.json())
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  return { data, loading, error, fetch }
}

export function useRiskSuppliers() {
  return useFetch('/api/risk/suppliers')
}

export function useRiskGeographic() {
  return useFetch('/api/risk/geographic')
}

export function useRiskEvents() {
  return useFetch('/api/risk/events')
}

export function useComponents() {
  return useFetch('/api/inventory/components')
}

export function useSuppliers() {
  return useFetch('/api/inventory/suppliers')
}

export async function runCypher(cypher) {
  const res = await fetch(BASE + '/api/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cypher }),
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json.detail || 'Query failed')
  return json
}
