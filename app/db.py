"""
app/db.py
=========
Neo4j connection manager for the Streamlit app.

Uses st.cache_resource to create a single shared driver instance
across all Streamlit sessions — avoids creating a new connection
pool on every page rerender.

Interview talking point:
  st.cache_resource is Streamlit's singleton pattern for shared,
  non-serializable objects like database connections.
  It's equivalent to a connection pool — one driver, many sessions.
"""

import os

import streamlit as st
from neo4j import GraphDatabase
from neo4j.exceptions import ServiceUnavailable


@st.cache_resource(show_spinner="Connecting to Neo4j...")
def get_driver():
    """Create and cache a Neo4j driver instance (singleton)."""
    uri      = os.getenv("NEO4J_URI",      "bolt://localhost:7687")
    user     = os.getenv("NEO4J_USER",     "neo4j")
    password = os.getenv("NEO4J_PASSWORD", "changeme123")

    driver = GraphDatabase.driver(uri, auth=(user, password))

    try:
        driver.verify_connectivity()
    except ServiceUnavailable:
        st.error(
            f"Cannot connect to Neo4j at `{uri}`. "
            "Make sure Docker Compose is running: `docker compose up -d`"
        )
        st.stop()

    return driver


def run_query(cypher: str, params: dict = None) -> list[dict]:
    """Execute a read query and return results as a list of dicts."""
    driver = get_driver()
    with driver.session() as session:
        result = session.run(cypher, params or {})
        return [dict(r) for r in result]


def get_graph_stats() -> dict:
    """Fetch summary statistics about the current graph state."""
    node_counts = run_query("""
        MATCH (n)
        RETURN labels(n)[0] AS label, count(n) AS count
        ORDER BY count DESC
    """)

    rel_counts = run_query("""
        MATCH ()-[r]->()
        RETURN type(r) AS rel_type, count(r) AS count
        ORDER BY count DESC
    """)

    sole_sources = run_query("""
        MATCH (s:Supplier)-[r:SUPPLIES_TO]->(m:Manufacturer)
        WHERE r.is_sole_source = true
        RETURN s.name AS supplier, r.component AS component,
               m.name AS manufacturer, s.risk_score AS risk_score
        ORDER BY risk_score DESC
    """)

    critical_components = run_query("""
        MATCH (c:Component)
        WHERE c.criticality = 'CRITICAL'
        RETURN c.name AS name, c.lead_time_days AS lead_time_days,
               c.has_substitute AS has_substitute
        ORDER BY c.lead_time_days DESC
    """)

    active_events = run_query("""
        MATCH (e:RiskEvent)
        WHERE e.is_ongoing = true
        RETURN e.name AS name, e.event_type AS type, e.severity AS severity
        ORDER BY e.severity DESC
    """)

    return {
        "node_counts": node_counts,
        "rel_counts": rel_counts,
        "sole_sources": sole_sources,
        "critical_components": critical_components,
        "active_events": active_events,
        "total_nodes": sum(r["count"] for r in node_counts),
        "total_rels": sum(r["count"] for r in rel_counts),
    }
