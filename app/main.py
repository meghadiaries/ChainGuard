"""
app/main.py
===========
Streamlit Phase 1 shell — graph explorer UI.

This is the Phase 1 version: read-only graph exploration.
No LLM yet. Just Neo4j visualization and stats.

Phases 2–5 will add:
  - Natural language query input (Phase 3)
  - Chat history (Phase 3)
  - LLM-generated Cypher display (Phase 3)
  - Evaluation results (Phase 5)

Run locally (outside Docker):
  NEO4J_URI=bolt://localhost:7687 streamlit run app/main.py

Run via Docker Compose:
  docker compose up -d
  Open http://localhost:8501
"""

import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import streamlit as st
from streamlit_agraph import agraph, Node, Edge, Config

from app.db import run_query, get_graph_stats

# ──────────────────────────────────────────────
# Page Configuration
# ──────────────────────────────────────────────
st.set_page_config(
    page_title="Supply Chain Knowledge Graph",
    page_icon="🔗",
    layout="wide",
    initial_sidebar_state="expanded",
)

# ──────────────────────────────────────────────
# Custom CSS — clean, dark-ish styling
# ──────────────────────────────────────────────
st.markdown("""
<style>
    .main-header {
        font-size: 2rem;
        font-weight: 700;
        color: #1f77b4;
        margin-bottom: 0.2rem;
    }
    .sub-header {
        font-size: 0.95rem;
        color: #888;
        margin-bottom: 1.5rem;
    }
    .metric-card {
        background: #f8f9fa;
        border-radius: 8px;
        padding: 1rem;
        border-left: 4px solid #1f77b4;
    }
    .risk-critical { color: #dc3545; font-weight: 700; }
    .risk-high     { color: #fd7e14; font-weight: 600; }
    .risk-medium   { color: #ffc107; font-weight: 600; }
    .risk-low      { color: #28a745; font-weight: 600; }
    .sole-source-warning {
        background: #fff3cd;
        border: 1px solid #ffc107;
        border-radius: 6px;
        padding: 0.75rem;
        margin: 0.5rem 0;
    }
</style>
""", unsafe_allow_html=True)


# ──────────────────────────────────────────────
# Node color/size config per label
# ──────────────────────────────────────────────
NODE_CONFIG = {
    "Supplier":         {"color": "#1f77b4", "size": 20, "shape": "dot"},
    "Component":        {"color": "#ff7f0e", "size": 15, "shape": "diamond"},
    "Manufacturer":     {"color": "#2ca02c", "size": 25, "shape": "star"},
    "GeographicRegion": {"color": "#9467bd", "size": 18, "shape": "square"},
    "RiskEvent":        {"color": "#d62728", "size": 22, "shape": "triangle"},
}

EDGE_COLOR = {
    "SUPPLIES_TO":  "#1f77b4",
    "PRODUCES":     "#ff7f0e",
    "DEPENDS_ON":   "#e377c2",
    "LOCATED_IN":   "#9467bd",
    "AFFECTED_BY":  "#d62728",
}


def build_agraph_nodes_edges(records: list[dict]) -> tuple[list[Node], list[Edge]]:
    """Convert Neo4j records to streamlit-agraph Node and Edge objects."""
    nodes_map: dict[str, Node] = {}
    edges: list[Edge] = []

    for record in records:
        # Source node
        src_id    = record.get("src_id",    record.get("source_id"))
        src_name  = record.get("src_name",  record.get("source_name"))
        src_label = record.get("src_label", record.get("source_label", "Unknown"))

        if src_id and src_name and src_id not in nodes_map:
            cfg = NODE_CONFIG.get(src_label, {"color": "#aaa", "size": 15, "shape": "dot"})
            nodes_map[src_id] = Node(
                id=str(src_id),
                label=src_name,
                size=cfg["size"],
                color=cfg["color"],
                shape=cfg["shape"],
                title=f"{src_label}: {src_name}",
            )

        # Target node
        tgt_id    = record.get("tgt_id",    record.get("target_id"))
        tgt_name  = record.get("tgt_name",  record.get("target_name"))
        tgt_label = record.get("tgt_label", record.get("target_label", "Unknown"))

        if tgt_id and tgt_name and tgt_id not in nodes_map:
            cfg = NODE_CONFIG.get(tgt_label, {"color": "#aaa", "size": 15, "shape": "dot"})
            nodes_map[tgt_id] = Node(
                id=str(tgt_id),
                label=tgt_name,
                size=cfg["size"],
                color=cfg["color"],
                shape=cfg["shape"],
                title=f"{tgt_label}: {tgt_name}",
            )

        # Edge
        rel_type = record.get("rel_type", "RELATED_TO")
        if src_id and tgt_id:
            edges.append(Edge(
                source=str(src_id),
                target=str(tgt_id),
                label=rel_type,
                color=EDGE_COLOR.get(rel_type, "#888"),
            ))

    return list(nodes_map.values()), edges


def graph_visualization_config(height: int = 500) -> Config:
    """Return streamlit-agraph Config object."""
    return Config(
        width="100%",
        height=height,
        directed=True,
        physics=True,
        hierarchical=False,
        nodeHighlightBehavior=True,
        highlightColor="#F7A7A6",
        collapsible=False,
        node={"labelProperty": "label"},
        link={"labelProperty": "label", "renderLabel": True},
    )


# ──────────────────────────────────────────────
# Sidebar
# ──────────────────────────────────────────────
with st.sidebar:
    st.markdown("## 🔗 Supply Chain KG")
    st.markdown("---")

    # Fetch stats
    try:
        stats = get_graph_stats()

        st.metric("Total Entities",      stats["total_nodes"])
        st.metric("Total Relationships", stats["total_rels"])

        st.markdown("---")
        st.markdown("**Active Risk Events**")
        for event in stats["active_events"]:
            severity_class = f"risk-{event['severity'].lower()}"
            st.markdown(
                f"<span class='{severity_class}'>● {event['name']}</span>",
                unsafe_allow_html=True,
            )

        st.markdown("---")
        st.markdown("**Single Points of Failure**")
        if stats["sole_sources"]:
            for ss in stats["sole_sources"]:
                risk_pct = int((ss.get("risk_score") or 0) * 100)
                st.markdown(
                    f"<div class='sole-source-warning'>"
                    f"⚠ <b>{ss['supplier']}</b><br/>"
                    f"→ {ss['component']}<br/>"
                    f"Risk: {risk_pct}%</div>",
                    unsafe_allow_html=True,
                )
        else:
            st.success("No sole-source suppliers found")

    except Exception as e:
        st.error(f"DB Error: {e}")
        st.info("Run `docker compose up -d` and `python scripts/seed_graph.py`")


# ──────────────────────────────────────────────
# Main Content
# ──────────────────────────────────────────────
st.markdown("<div class='main-header'>🔗 Supply Chain Knowledge Graph</div>", unsafe_allow_html=True)
st.markdown("<div class='sub-header'>Phase 1 — Graph Explorer | Phase 3 will add natural language querying</div>", unsafe_allow_html=True)

# ── Tabs ─────────────────────────────────────
tab1, tab2, tab3, tab4 = st.tabs([
    "🕸️ Graph View",
    "⚠️ Risk Dashboard",
    "📦 Inventory View",
    "🔍 Cypher Explorer",
])


# ── Tab 1: Graph View ─────────────────────────
with tab1:
    st.subheader("Full Supply Chain Graph")
    st.caption("Nodes: 🔵 Supplier · 🟠 Component · 🟢 Manufacturer · 🟣 Region · 🔴 RiskEvent")

    view_options = st.multiselect(
        "Filter relationship types",
        ["SUPPLIES_TO", "PRODUCES", "DEPENDS_ON", "LOCATED_IN", "AFFECTED_BY"],
        default=["SUPPLIES_TO", "PRODUCES", "AFFECTED_BY"],
    )

    if view_options:
        rel_filter = "|".join(view_options)
        records = run_query(f"""
            MATCH (a)-[r:{rel_filter}]->(b)
            RETURN
                id(a)          AS src_id,
                a.name         AS src_name,
                labels(a)[0]   AS src_label,
                type(r)        AS rel_type,
                id(b)          AS tgt_id,
                b.name         AS tgt_name,
                labels(b)[0]   AS tgt_label
            LIMIT 80
        """)

        if records:
            nodes, edges = build_agraph_nodes_edges(records)
            agraph(nodes=nodes, edges=edges, config=graph_visualization_config(600))
        else:
            st.info("No data found. Run the seed script: `python scripts/seed_graph.py`")
    else:
        st.info("Select at least one relationship type to visualize")


# ── Tab 2: Risk Dashboard ─────────────────────
with tab2:
    st.subheader("Risk Analysis Dashboard")

    col1, col2 = st.columns(2)

    with col1:
        st.markdown("**🔴 Highest Risk Suppliers**")
        high_risk = run_query("""
            MATCH (s:Supplier)
            WHERE s.risk_score IS NOT NULL
            OPTIONAL MATCH (s)-[:LOCATED_IN]->(g:GeographicRegion)
            RETURN s.name AS Supplier, s.country AS Country,
                   s.tier AS Tier,
                   round(s.risk_score * 100) AS `Risk Score (%)`,
                   g.name AS Region,
                   g.risk_factors AS `Region Risk Factors`
            ORDER BY s.risk_score DESC
            LIMIT 5
        """)
        if high_risk:
            st.dataframe(high_risk, use_container_width=True)

    with col2:
        st.markdown("**🌍 Geographic Risk Concentration**")
        geo_risk = run_query("""
            MATCH (s:Supplier)-[:LOCATED_IN]->(g:GeographicRegion)
            WITH g, count(s) AS supplier_count,
                 avg(s.risk_score) AS avg_risk,
                 collect(s.name) AS suppliers
            RETURN g.name AS Region,
                   supplier_count AS `Suppliers`,
                   round(avg_risk * 100) AS `Avg Risk (%)`,
                   suppliers AS `Supplier List`
            ORDER BY avg_risk DESC
        """)
        if geo_risk:
            st.dataframe(geo_risk, use_container_width=True)

    st.markdown("---")
    st.markdown("**🔗 Active Risk Event Impacts**")
    event_impacts = run_query("""
        MATCH (s:Supplier)-[r:AFFECTED_BY]->(e:RiskEvent)
        WHERE r.is_currently_active = true
        RETURN s.name AS Supplier,
               e.name AS `Risk Event`,
               e.event_type AS `Event Type`,
               e.severity AS Severity,
               r.impact_level AS `Impact Level`,
               r.estimated_recovery_days AS `Recovery Days`,
               r.production_impact_percentage AS `Production Impact (%)`
        ORDER BY r.production_impact_percentage DESC
    """)
    if event_impacts:
        st.dataframe(event_impacts, use_container_width=True)


# ── Tab 3: Inventory View ─────────────────────
with tab3:
    st.subheader("Component & Supplier Inventory")

    col1, col2 = st.columns([1, 1])

    with col1:
        st.markdown("**🔴 Critical Components**")
        critical = run_query("""
            MATCH (c:Component)
            OPTIONAL MATCH (s:Supplier)-[:PRODUCES]->(c)
            RETURN c.name AS Component,
                   c.criticality AS Criticality,
                   c.lead_time_days AS `Lead Time (days)`,
                   c.has_substitute AS `Has Substitute`,
                   count(s) AS `Known Suppliers`
            ORDER BY
                CASE c.criticality
                    WHEN 'CRITICAL' THEN 1
                    WHEN 'HIGH' THEN 2
                    WHEN 'MEDIUM' THEN 3
                    ELSE 4
                END
        """)
        if critical:
            st.dataframe(critical, use_container_width=True)

    with col2:
        st.markdown("**🏭 Supplier Capabilities**")
        capabilities = run_query("""
            MATCH (s:Supplier)
            RETURN s.name AS Supplier,
                   s.tier AS Tier,
                   s.country AS Country,
                   size(s.capabilities) AS `Capability Count`,
                   s.capabilities AS Capabilities
            ORDER BY s.tier, s.risk_score DESC
        """)
        if capabilities:
            st.dataframe(capabilities, use_container_width=True)


# ── Tab 4: Cypher Explorer ────────────────────
with tab4:
    st.subheader("Direct Cypher Query Explorer")
    st.caption(
        "Run any read-only Cypher query against the graph. "
        "Phase 3 will generate these automatically from natural language."
    )

    # Preset queries
    PRESET_QUERIES = {
        "Select a preset...": "",
        "All nodes and their labels": "MATCH (n) RETURN labels(n)[0] AS label, n.name AS name LIMIT 30",
        "Sole-source suppliers (SPOFs)": """
MATCH (s:Supplier)-[r:SUPPLIES_TO]->(m:Manufacturer)
WHERE r.is_sole_source = true
RETURN s.name AS supplier, s.risk_score, r.component, m.name AS manufacturer""",
        "3-hop cascade from TSMC": """
MATCH (s:Supplier {name: 'TSMC'})-[:PRODUCES]->(c:Component)
MATCH path = (c)-[:DEPENDS_ON*0..3]->(upstream:Component)
RETURN s.name AS trigger, [n IN nodes(path) | n.name] AS cascade_chain
LIMIT 20""",
        "Suppliers with no alternative sources": """
MATCH (s:Supplier)-[p:PRODUCES]->(c:Component)
WHERE p.alternative_sources = 0
RETURN s.name AS sole_supplier, c.name AS component,
       c.criticality, s.risk_score
ORDER BY s.risk_score DESC""",
        "Active risk events and affected suppliers": """
MATCH (s:Supplier)-[r:AFFECTED_BY]->(e:RiskEvent)
WHERE e.is_ongoing = true AND r.is_currently_active = true
RETURN e.name AS event, e.severity, s.name AS supplier,
       r.production_impact_percentage AS impact_pct,
       r.estimated_recovery_days AS recovery_days
ORDER BY r.production_impact_percentage DESC""",
    }

    preset = st.selectbox("Preset queries (study these for interviews)", list(PRESET_QUERIES.keys()))
    default_query = PRESET_QUERIES[preset]

    query = st.text_area(
        "Cypher Query",
        value=default_query,
        height=120,
        placeholder="MATCH (n) RETURN n LIMIT 10",
    )

    col1, col2 = st.columns([1, 4])
    with col1:
        run_btn = st.button("▶ Run Query", type="primary")
    with col2:
        st.caption("⚠ Only MATCH queries allowed — no writes")

    if run_btn and query.strip():
        # Basic safety check (Phase 3 has a full denylist implementation)
        dangerous = ["CREATE", "DELETE", "SET", "REMOVE", "MERGE", "DROP"]
        if any(kw in query.upper() for kw in dangerous):
            st.error("🚫 Write operations are not allowed in the explorer.")
        else:
            try:
                results = run_query(query)
                if results:
                    st.success(f"✓ {len(results)} rows returned")
                    st.dataframe(results, use_container_width=True)
                else:
                    st.info("Query returned no results.")
            except Exception as e:
                st.error(f"Query error: {e}")
                st.info("💡 Check your Cypher syntax. Use the Neo4j Browser at http://localhost:7474 for debugging.")


# ──────────────────────────────────────────────
# Footer
# ──────────────────────────────────────────────
st.markdown("---")
st.caption(
    "🔗 Supply Chain Knowledge Graph · Phase 1/5 · "
    "Neo4j + Streamlit · "
    "Phase 3 adds LangGraph Text-to-Cypher agent"
)
