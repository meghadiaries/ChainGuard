"""
api/main.py
===========
FastAPI backend for ChainGuard React frontend.
Exposes Neo4j data as REST endpoints.
"""
import os
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from neo4j import GraphDatabase
from .routers import ingestion

app = FastAPI(title="ChainGuard API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(ingestion.router)


NEO4J_URI      = os.getenv("NEO4J_URI",      "bolt://neo4j:7687")
NEO4J_USER     = os.getenv("NEO4J_USER",     "neo4j")
NEO4J_PASSWORD = os.getenv("NEO4J_PASSWORD", "changeme123")

_driver = None

def get_driver():
    global _driver
    if _driver is None:
        _driver = GraphDatabase.driver(NEO4J_URI, auth=(NEO4J_USER, NEO4J_PASSWORD))
    return _driver

def run_query(cypher: str, params: dict = None):
    with get_driver().session() as session:
        result = session.run(cypher, params or {})
        return [dict(r) for r in result]

# ── Health ──────────────────────────────────────
@app.get("/api/health")
def health():
    try:
        get_driver().verify_connectivity()
        return {"status": "connected", "uri": NEO4J_URI}
    except Exception as e:
        return {"status": "disconnected", "error": str(e)}

# ── Stats ───────────────────────────────────────
@app.get("/api/stats")
def get_stats():
    node_counts = run_query(
        "MATCH (n) RETURN labels(n)[0] AS label, count(n) AS count ORDER BY count DESC"
    )
    rel_counts = run_query(
        "MATCH ()-[r]->() RETURN type(r) AS rel_type, count(r) AS count ORDER BY count DESC"
    )
    sole_sources = run_query("""
        MATCH (s:Supplier)-[r:SUPPLIES_TO]->(m:Manufacturer)
        WHERE r.is_sole_source = true
        RETURN s.name AS supplier, r.component AS component,
               m.name AS manufacturer, s.risk_score AS risk_score
        ORDER BY risk_score DESC
    """)
    active_events = run_query("""
        MATCH (e:RiskEvent) WHERE e.is_ongoing = true
        RETURN e.name AS name, e.event_type AS type, e.severity AS severity
        ORDER BY e.severity DESC
    """)
    return {
        "total_nodes": sum(r["count"] for r in node_counts),
        "total_rels":  sum(r["count"] for r in rel_counts),
        "node_counts": node_counts,
        "rel_counts":  rel_counts,
        "sole_sources": sole_sources,
        "active_events": active_events,
    }

# ── Graph ────────────────────────────────────────
@app.get("/api/graph")
def get_graph(rels: str = "SUPPLIES_TO|PRODUCES|AFFECTED_BY"):
    return run_query(f"""
        MATCH (a)-[r:{rels}]->(b)
        RETURN id(a) AS src_id, a.name AS src_name, labels(a)[0] AS src_label,
               type(r) AS rel_type,
               id(b) AS tgt_id, b.name AS tgt_name, labels(b)[0] AS tgt_label
        LIMIT 100
    """)

@app.get("/api/graph/nodes/all")
def get_all_nodes():
    """Returns all node names + labels for search autocomplete."""
    return run_query("""
        MATCH (n)
        RETURN id(n) AS id, n.name AS name, labels(n)[0] AS label
        ORDER BY n.name
    """)

@app.get("/api/graph/node/{node_id}")
def get_node_detail(node_id: int):
    """
    Returns full node detail for the NodeDrawer:
      - All node properties
      - Incoming relationships grouped by type
      - Outgoing relationships grouped by type
    """
    # Node properties
    node_rows = run_query("""
        MATCH (n) WHERE id(n) = $nid
        RETURN labels(n)[0] AS label, properties(n) AS props
    """, {"nid": node_id})

    if not node_rows:
        raise HTTPException(404, "Node not found")

    node_label = node_rows[0]["label"]
    node_props = node_rows[0]["props"]

    # Outgoing relationships
    out_rows = run_query("""
        MATCH (n)-[r]->(m) WHERE id(n) = $nid
        RETURN type(r) AS rel_type,
               id(m)   AS neighbor_id,
               m.name  AS neighbor_name,
               labels(m)[0] AS neighbor_label,
               properties(r) AS rel_props
        ORDER BY rel_type, m.name
    """, {"nid": node_id})

    # Incoming relationships
    in_rows = run_query("""
        MATCH (m)-[r]->(n) WHERE id(n) = $nid
        RETURN type(r) AS rel_type,
               id(m)   AS neighbor_id,
               m.name  AS neighbor_name,
               labels(m)[0] AS neighbor_label,
               properties(r) AS rel_props
        ORDER BY rel_type, m.name
    """, {"nid": node_id})

    def group_by_type(rows):
        groups = {}
        for row in rows:
            rt = row["rel_type"]
            if rt not in groups:
                groups[rt] = {"rel_type": rt, "count": 0, "nodes": []}
            groups[rt]["count"] += 1
            groups[rt]["nodes"].append({
                "id":    row["neighbor_id"],
                "name":  row["neighbor_name"],
                "label": row["neighbor_label"],
                "rel_props": row["rel_props"],
            })
        return list(groups.values())

    return {
        "id":       node_id,
        "label":    node_label,
        "props":    node_props,
        "outgoing": group_by_type(out_rows),
        "incoming": group_by_type(in_rows),
        "out_count": len(out_rows),
        "in_count":  len(in_rows),
    }


# ── Risk ─────────────────────────────────────────
@app.get("/api/risk/suppliers")
def risk_suppliers():
    return run_query("""
        MATCH (s:Supplier) WHERE s.risk_score IS NOT NULL
        OPTIONAL MATCH (s)-[:LOCATED_IN]->(g:GeographicRegion)
        RETURN s.name AS name, s.country AS country, s.tier AS tier,
               round(s.risk_score * 100) AS risk_score, g.name AS region
        ORDER BY s.risk_score DESC LIMIT 8
    """)

@app.get("/api/risk/geographic")
def risk_geographic():
    return run_query("""
        MATCH (s:Supplier)-[:LOCATED_IN]->(g:GeographicRegion)
        WITH g, count(s) AS supplier_count, avg(s.risk_score) AS avg_risk,
             collect(s.name) AS suppliers
        RETURN g.name AS region, supplier_count,
               round(avg_risk * 100) AS avg_risk, suppliers
        ORDER BY avg_risk DESC
    """)

@app.get("/api/risk/events")
def risk_events():
    return run_query("""
        MATCH (s:Supplier)-[r:AFFECTED_BY]->(e:RiskEvent)
        WHERE r.is_currently_active = true
        RETURN s.name AS supplier, e.name AS event, e.event_type AS event_type,
               e.severity AS severity, r.impact_level AS impact_level,
               r.estimated_recovery_days AS recovery_days,
               r.production_impact_percentage AS impact_pct
        ORDER BY r.production_impact_percentage DESC
    """)

# ── Inventory ────────────────────────────────────
@app.get("/api/inventory/components")
def inventory_components():
    return run_query("""
        MATCH (c:Component)
        OPTIONAL MATCH (s:Supplier)-[:PRODUCES]->(c)
        RETURN c.name AS name, c.criticality AS criticality,
               c.lead_time_days AS lead_time_days,
               c.has_substitute AS has_substitute,
               count(s) AS known_suppliers
        ORDER BY CASE c.criticality
            WHEN 'CRITICAL' THEN 1 WHEN 'HIGH' THEN 2 WHEN 'MEDIUM' THEN 3 ELSE 4 END
    """)

@app.get("/api/inventory/suppliers")
def inventory_suppliers():
    return run_query("""
        MATCH (s:Supplier)
        RETURN s.name AS name, s.tier AS tier, s.country AS country,
               s.risk_score AS risk_score,
               size(s.capabilities) AS capability_count,
               s.capabilities AS capabilities
        ORDER BY s.tier, s.risk_score DESC
    """)

# ── Cypher Explorer ───────────────────────────────
@app.post("/api/query")
def execute_query(body: dict):
    cypher = body.get("cypher", "").strip()
    if not cypher:
        raise HTTPException(400, "No query provided")
    blocked = ["CREATE", "DELETE", "SET", "REMOVE", "MERGE", "DROP", "DETACH"]
    if any(kw in cypher.upper() for kw in blocked):
        raise HTTPException(400, "Write operations are not permitted in the explorer")
    try:
        return run_query(cypher)
    except Exception as e:
        raise HTTPException(400, str(e))
