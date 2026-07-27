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
import streamlit.components.v1 as components
from streamlit_agraph import agraph, Node, Edge, Config

from app.db import run_query, get_graph_stats

# ──────────────────────────────────────────────
# Page Configuration
# ──────────────────────────────────────────────
st.set_page_config(
    page_title="ChainGuard — Supply Chain Intelligence",
    page_icon="🛡️",
    layout="wide",
    initial_sidebar_state="expanded",
)

# ──────────────────────────────────────────────
# Master CSS — full professional override
# ──────────────────────────────────────────────
st.markdown("""
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap');

/* === TOKENS === */
:root {
    --bg-base:        #0D1117;
    --bg-surface:     #161B22;
    --bg-elevated:    #1C2128;
    --bg-overlay:     #21262D;
    --border-subtle:  rgba(255,255,255,0.06);
    --border-default: rgba(255,255,255,0.12);
    --border-strong:  rgba(255,255,255,0.20);
    --text-primary:   #E6EDF3;
    --text-secondary: #8B949E;
    --text-muted:     #484F58;
    --amber:          #D4A017;
    --amber-glow:     rgba(212,160,23,0.15);
    --amber-border:   rgba(212,160,23,0.30);
    --green:          #3FB950;
    --green-glow:     rgba(63,185,80,0.12);
    --red:            #F85149;
    --red-glow:       rgba(248,81,73,0.12);
    --blue:           #58A6FF;
    --blue-glow:      rgba(88,166,255,0.12);
    --purple:         #BC8CFF;
}

/* === GLOBAL RESET === */
*, *::before, *::after { box-sizing: border-box; }

html, body, .stApp, [data-testid="stAppViewContainer"],
[data-testid="stMain"], [data-testid="block-container"],
section.main > div {
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif !important;
    background-color: var(--bg-base) !important;
    color: var(--text-primary) !important;
}

/* Remove Streamlit top padding */
[data-testid="block-container"] {
    padding-top: 1.5rem !important;
    padding-bottom: 2rem !important;
    max-width: 100% !important;
}

/* === SIDEBAR === */
[data-testid="stSidebar"] {
    background-color: var(--bg-surface) !important;
    border-right: 1px solid var(--border-subtle) !important;
}
[data-testid="stSidebar"] > div:first-child {
    padding: 1.5rem 1.25rem !important;
}

/* === HIDE DEFAULT STREAMLIT CHROME === */
#MainMenu, footer, header, [data-testid="stToolbar"] {
    display: none !important;
}

/* === TABS === */
[data-testid="stTabs"] > div:first-child {
    border-bottom: 1px solid var(--border-subtle) !important;
    gap: 0 !important;
    background: transparent !important;
}
[data-baseweb="tab-list"] {
    background: transparent !important;
    gap: 0 !important;
}
[data-baseweb="tab"] {
    background: transparent !important;
    border: none !important;
    border-bottom: 2px solid transparent !important;
    color: var(--text-secondary) !important;
    font-family: 'Inter', sans-serif !important;
    font-size: 0.82rem !important;
    font-weight: 500 !important;
    padding: 0.65rem 1.1rem !important;
    margin-right: 0.1rem !important;
    letter-spacing: 0.01em !important;
    transition: all 0.2s ease !important;
    border-radius: 0 !important;
}
[data-baseweb="tab"]:hover {
    color: var(--text-primary) !important;
    background: rgba(255,255,255,0.03) !important;
}
[data-baseweb="tab"][aria-selected="true"] {
    color: var(--amber) !important;
    border-bottom: 2px solid var(--amber) !important;
    background: transparent !important;
    font-weight: 600 !important;
}
[data-baseweb="tab-panel"] {
    background: transparent !important;
    padding: 1.5rem 0 0 0 !important;
}

/* === BUTTONS === */
.stButton > button {
    font-family: 'Inter', sans-serif !important;
    font-size: 0.82rem !important;
    font-weight: 500 !important;
    background-color: var(--bg-elevated) !important;
    color: var(--text-primary) !important;
    border: 1px solid var(--border-default) !important;
    border-radius: 6px !important;
    padding: 0.45rem 1rem !important;
    transition: all 0.15s ease !important;
    letter-spacing: 0.01em !important;
}
.stButton > button:hover {
    background-color: var(--bg-overlay) !important;
    border-color: var(--border-strong) !important;
    color: var(--text-primary) !important;
}
.stButton > button[kind="primary"] {
    background-color: var(--amber) !important;
    color: #0D1117 !important;
    border-color: var(--amber) !important;
    font-weight: 600 !important;
}
.stButton > button[kind="primary"]:hover {
    background-color: #C49010 !important;
    border-color: #C49010 !important;
}
.stButton > button:focus {
    outline: 2px solid var(--amber) !important;
    outline-offset: 2px !important;
}

/* === INPUTS & SELECTS === */
.stTextArea textarea,
.stSelectbox > div > div,
.stMultiSelect > div > div {
    background-color: var(--bg-surface) !important;
    border: 1px solid var(--border-default) !important;
    border-radius: 6px !important;
    color: var(--text-primary) !important;
    font-family: 'Inter', sans-serif !important;
    font-size: 0.85rem !important;
}
.stTextArea textarea:focus,
.stSelectbox > div > div:focus-within,
.stMultiSelect > div > div:focus-within {
    border-color: var(--amber) !important;
    box-shadow: 0 0 0 3px rgba(212,160,23,0.1) !important;
}

/* === MULTISELECT TAGS === */
[data-baseweb="tag"] {
    background-color: var(--bg-overlay) !important;
    border: 1px solid var(--border-default) !important;
    border-radius: 4px !important;
    color: var(--text-primary) !important;
    font-family: 'JetBrains Mono', monospace !important;
    font-size: 0.72rem !important;
}

/* === DATAFRAMES === */
[data-testid="stDataFrame"] > div {
    border: 1px solid var(--border-subtle) !important;
    border-radius: 8px !important;
    overflow: hidden !important;
}
[data-testid="stDataFrame"] iframe {
    background-color: var(--bg-surface) !important;
    border-radius: 8px !important;
}

/* === METRICS === */
[data-testid="stMetric"] {
    background: var(--bg-surface) !important;
    border: 1px solid var(--border-subtle) !important;
    border-radius: 8px !important;
    padding: 1rem !important;
}

/* === ALERTS & INFO === */
.stAlert {
    border-radius: 8px !important;
    border: 1px solid var(--border-subtle) !important;
}

/* === ACCESSIBILITY FOCUS === */
button:focus-visible, input:focus-visible,
select:focus-visible, textarea:focus-visible,
[role="button"]:focus-visible {
    outline: 2px solid var(--amber) !important;
    outline-offset: 2px !important;
}

/* === SCROLLBAR === */
::-webkit-scrollbar { width: 6px; height: 6px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: var(--bg-overlay); border-radius: 3px; }
::-webkit-scrollbar-thumb:hover { background: var(--border-strong); }

/* === REDUCED MOTION === */
@media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
        animation-duration: 0.01ms !important;
        transition-duration: 0.01ms !important;
    }
}

/* === LABEL TEXT === */
label, .stSelectbox label, .stMultiSelect label,
.stTextArea label, [data-testid="stWidgetLabel"] {
    font-family: 'Inter', sans-serif !important;
    font-size: 0.78rem !important;
    font-weight: 500 !important;
    color: var(--text-secondary) !important;
    text-transform: uppercase !important;
    letter-spacing: 0.06em !important;
    margin-bottom: 0.35rem !important;
}

/* === CAPTIONS & SMALL TEXT === */
.stCaption, small {
    color: var(--text-muted) !important;
    font-size: 0.75rem !important;
    font-family: 'Inter', sans-serif !important;
}

/* === DIVIDERS === */
hr {
    border: none !important;
    border-top: 1px solid var(--border-subtle) !important;
    margin: 1.25rem 0 !important;
}
</style>
""", unsafe_allow_html=True)


# ──────────────────────────────────────────────
# Graph Config
# ──────────────────────────────────────────────
NODE_CONFIG = {
    "Supplier":         {"color": "#58A6FF", "size": 22, "shape": "dot"},
    "Component":        {"color": "#D4A017", "size": 16, "shape": "diamond"},
    "Manufacturer":     {"color": "#3FB950", "size": 26, "shape": "star"},
    "GeographicRegion": {"color": "#8B949E", "size": 18, "shape": "square"},
    "RiskEvent":        {"color": "#F85149", "size": 24, "shape": "triangle"},
}
EDGE_COLOR = {
    "SUPPLIES_TO":  "#58A6FF",
    "PRODUCES":     "#D4A017",
    "DEPENDS_ON":   "#BC8CFF",
    "LOCATED_IN":   "#8B949E",
    "AFFECTED_BY":  "#F85149",
}


def build_agraph_nodes_edges(records):
    nodes_map = {}
    edges = []
    for record in records:
        src_id    = record.get("src_id",    record.get("source_id"))
        src_name  = record.get("src_name",  record.get("source_name"))
        src_label = record.get("src_label", record.get("source_label", "Unknown"))
        if src_id and src_name and src_id not in nodes_map:
            cfg = NODE_CONFIG.get(src_label, {"color": "#8B949E", "size": 15, "shape": "dot"})
            nodes_map[src_id] = Node(id=str(src_id), label=src_name,
                size=cfg["size"], color=cfg["color"], shape=cfg["shape"],
                title=f"{src_label}: {src_name}")
        tgt_id    = record.get("tgt_id",    record.get("target_id"))
        tgt_name  = record.get("tgt_name",  record.get("target_name"))
        tgt_label = record.get("tgt_label", record.get("target_label", "Unknown"))
        if tgt_id and tgt_name and tgt_id not in nodes_map:
            cfg = NODE_CONFIG.get(tgt_label, {"color": "#8B949E", "size": 15, "shape": "dot"})
            nodes_map[tgt_id] = Node(id=str(tgt_id), label=tgt_name,
                size=cfg["size"], color=cfg["color"], shape=cfg["shape"],
                title=f"{tgt_label}: {tgt_name}")
        rel_type = record.get("rel_type", "RELATED_TO")
        if src_id and tgt_id:
            edges.append(Edge(source=str(src_id), target=str(tgt_id),
                label=rel_type, color=EDGE_COLOR.get(rel_type, "#8B949E")))
    return list(nodes_map.values()), edges


def graph_config(height=550):
    return Config(width="100%", height=height, directed=True, physics=True,
        hierarchical=False, nodeHighlightBehavior=True,
        highlightColor="#D4A017", collapsible=False,
        node={"labelProperty": "label"},
        link={"labelProperty": "label", "renderLabel": True})


# ──────────────────────────────────────────────
# Fetch Stats
# ──────────────────────────────────────────────
stats = None
db_error = None
try:
    stats = get_graph_stats()
except Exception as e:
    db_error = str(e)


# ──────────────────────────────────────────────
# Sidebar
# ──────────────────────────────────────────────
with st.sidebar:
    # Brand
    st.markdown("""
<div style="display:flex;align-items:center;gap:10px;margin-bottom:4px;">
  <div style="width:32px;height:32px;background:linear-gradient(135deg,#D4A017,#C49010);
    border-radius:8px;display:flex;align-items:center;justify-content:center;
    font-size:16px;flex-shrink:0;">🛡️</div>
  <div>
    <div style="font-family:'Inter',sans-serif;font-size:0.95rem;font-weight:700;
      color:#E6EDF3;letter-spacing:-0.01em;">ChainGuard</div>
    <div style="font-family:'Inter',sans-serif;font-size:0.7rem;color:#8B949E;
      letter-spacing:0.04em;text-transform:uppercase;">Risk Intelligence</div>
  </div>
</div>
""", unsafe_allow_html=True)

    st.markdown("<hr/>", unsafe_allow_html=True)

    # Connection Status
    if db_error:
        st.markdown("""
<div style="display:flex;align-items:center;gap:8px;background:#1C0A0A;
  border:1px solid rgba(248,81,73,0.25);border-radius:6px;padding:8px 12px;margin-bottom:12px;">
  <div style="width:7px;height:7px;background:#F85149;border-radius:50%;
    box-shadow:0 0 6px #F85149;flex-shrink:0;"></div>
  <div style="font-family:'JetBrains Mono',monospace;font-size:0.72rem;color:#F85149;">
    DB OFFLINE</div>
</div>
""", unsafe_allow_html=True)
        st.error("Run `docker compose up -d` then seed the graph.")
    else:
        st.markdown("""
<div style="display:flex;align-items:center;gap:8px;background:#0A1F0A;
  border:1px solid rgba(63,185,80,0.25);border-radius:6px;padding:8px 12px;margin-bottom:4px;">
  <div style="width:7px;height:7px;background:#3FB950;border-radius:50%;
    box-shadow:0 0 8px #3FB950;flex-shrink:0;animation:pulse-green 2s ease-in-out infinite;"></div>
  <div style="font-family:'JetBrains Mono',monospace;font-size:0.72rem;color:#3FB950;font-weight:500;">
    CONNECTED</div>
</div>
<style>@keyframes pulse-green{0%,100%{box-shadow:0 0 4px #3FB950;}50%{box-shadow:0 0 12px #3FB950;}}</style>
""", unsafe_allow_html=True)

    # Connection Details
    st.markdown("""
<div style="font-family:'JetBrains Mono',monospace;font-size:0.7rem;
  color:#484F58;line-height:1.9;padding:6px 0 10px 0;border-bottom:1px solid rgba(255,255,255,0.06);">
  <span style="color:#8B949E;">host</span> · bolt://neo4j:7687<br/>
  <span style="color:#8B949E;">user</span> · neo4j<br/>
  <span style="color:#8B949E;">ver</span>  · 5.26-community+GDS
</div>
""", unsafe_allow_html=True)

    if stats:
        # Key metrics
        st.markdown("""
<div style="font-family:'Inter',sans-serif;font-size:0.7rem;font-weight:600;
  text-transform:uppercase;letter-spacing:0.08em;color:#484F58;
  margin:14px 0 8px 0;">Network Overview</div>
""", unsafe_allow_html=True)

        active = len(stats["active_events"])
        spofs  = len(stats["sole_sources"])

        col1, col2 = st.columns(2)
        with col1:
            st.markdown(f"""
<div style="background:#161B22;border:1px solid rgba(255,255,255,0.06);
  border-radius:8px;padding:10px 12px;margin-bottom:8px;">
  <div style="font-family:'JetBrains Mono',monospace;font-size:1.3rem;
    font-weight:700;color:#E6EDF3;line-height:1;">{stats['total_nodes']}</div>
  <div style="font-size:0.68rem;color:#8B949E;margin-top:3px;font-family:'Inter',sans-serif;">Entities</div>
</div>""", unsafe_allow_html=True)
        with col2:
            st.markdown(f"""
<div style="background:#161B22;border:1px solid rgba(255,255,255,0.06);
  border-radius:8px;padding:10px 12px;margin-bottom:8px;">
  <div style="font-family:'JetBrains Mono',monospace;font-size:1.3rem;
    font-weight:700;color:#E6EDF3;line-height:1;">{stats['total_rels']}</div>
  <div style="font-size:0.68rem;color:#8B949E;margin-top:3px;font-family:'Inter',sans-serif;">Relations</div>
</div>""", unsafe_allow_html=True)

        col3, col4 = st.columns(2)
        with col3:
            inc_color = "#F85149" if active > 0 else "#3FB950"
            st.markdown(f"""
<div style="background:#161B22;border:1px solid rgba(255,255,255,0.06);
  border-radius:8px;padding:10px 12px;">
  <div style="font-family:'JetBrains Mono',monospace;font-size:1.3rem;
    font-weight:700;color:{inc_color};line-height:1;">{active}</div>
  <div style="font-size:0.68rem;color:#8B949E;margin-top:3px;font-family:'Inter',sans-serif;">Incidents</div>
</div>""", unsafe_allow_html=True)
        with col4:
            spof_color = "#D4A017" if spofs > 0 else "#3FB950"
            st.markdown(f"""
<div style="background:#161B22;border:1px solid rgba(255,255,255,0.06);
  border-radius:8px;padding:10px 12px;">
  <div style="font-family:'JetBrains Mono',monospace;font-size:1.3rem;
    font-weight:700;color:{spof_color};line-height:1;">{spofs}</div>
  <div style="font-size:0.68rem;color:#8B949E;margin-top:3px;font-family:'Inter',sans-serif;">SPOFs</div>
</div>""", unsafe_allow_html=True)

        # Active Events
        if stats["active_events"]:
            st.markdown("""
<div style="font-family:'Inter',sans-serif;font-size:0.7rem;font-weight:600;
  text-transform:uppercase;letter-spacing:0.08em;color:#484F58;
  margin:16px 0 8px 0;">Active Threats</div>
""", unsafe_allow_html=True)
            for ev in stats["active_events"]:
                sev = ev.get("severity", "")
                color = "#F85149" if sev == "CRITICAL" else "#D4A017" if sev == "HIGH" else "#8B949E"
                st.markdown(f"""
<div style="display:flex;align-items:flex-start;gap:8px;
  padding:8px 10px;margin-bottom:4px;background:#161B22;
  border:1px solid rgba(255,255,255,0.05);border-radius:6px;border-left:3px solid {color};">
  <div style="flex:1;min-width:0;">
    <div style="font-size:0.75rem;color:#E6EDF3;font-family:'Inter',sans-serif;
      font-weight:500;line-height:1.3;white-space:normal;">{ev['name']}</div>
    <div style="font-size:0.65rem;color:{color};font-family:'JetBrains Mono',monospace;
      margin-top:2px;">{sev}</div>
  </div>
</div>""", unsafe_allow_html=True)

        # SPOFs
        if stats["sole_sources"]:
            st.markdown("""
<div style="font-family:'Inter',sans-serif;font-size:0.7rem;font-weight:600;
  text-transform:uppercase;letter-spacing:0.08em;color:#484F58;
  margin:16px 0 8px 0;">Single Points of Failure</div>
""", unsafe_allow_html=True)
            for ss in stats["sole_sources"]:
                risk = int((ss.get("risk_score") or 0) * 100)
                st.markdown(f"""
<div style="padding:8px 10px;margin-bottom:4px;background:#1A0E00;
  border:1px solid rgba(212,160,23,0.2);border-radius:6px;border-left:3px solid #D4A017;">
  <div style="font-size:0.75rem;color:#E6EDF3;font-weight:600;
    font-family:'Inter',sans-serif;">{ss['supplier']}</div>
  <div style="font-size:0.68rem;color:#8B949E;margin-top:2px;
    font-family:'Inter',sans-serif;">{ss['component']}</div>
  <div style="font-size:0.65rem;color:#D4A017;margin-top:4px;
    font-family:'JetBrains Mono',monospace;">RISK SCORE · {risk}%</div>
</div>""", unsafe_allow_html=True)


# ──────────────────────────────────────────────
# Main Header
# ──────────────────────────────────────────────
st.markdown("""
<div style="margin-bottom:0.25rem;">
  <div style="display:flex;align-items:center;gap:12px;">
    <div style="font-family:'Inter',sans-serif;font-size:1.6rem;font-weight:700;
      color:#E6EDF3;letter-spacing:-0.02em;line-height:1.2;">
      Supply Chain Risk Intelligence
    </div>
  </div>
  <div style="font-family:'Inter',sans-serif;font-size:0.85rem;color:#8B949E;
    margin-top:4px;">
    Live graph analysis · Neo4j Knowledge Graph · Phase 1 of 5
  </div>
</div>
""", unsafe_allow_html=True)

# ──────────────────────────────────────────────
# Cascade Risk Radar — Signature Element
# ──────────────────────────────────────────────
if stats:
    active_incidents = len(stats["active_events"])
    spof_count       = len(stats["sole_sources"])
    vuln_pct         = min(100, int((active_incidents * 15) + (spof_count * 20)))
    vuln_color       = "#F85149" if vuln_pct >= 60 else "#D4A017" if vuln_pct >= 30 else "#3FB950"

    radar_html = f"""
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap');
.rh-wrap {{
  font-family:'Inter',sans-serif;
  background:linear-gradient(135deg, #161B22 0%, #1C2128 100%);
  border:1px solid rgba(255,255,255,0.08);
  border-radius:12px;
  padding:24px 28px;
  position:relative;
  overflow:hidden;
  margin-bottom:8px;
}}
.rh-wrap::before {{
  content:'';position:absolute;top:-60px;right:-60px;
  width:220px;height:220px;
  background:radial-gradient(circle, rgba(212,160,23,0.07) 0%, transparent 70%);
  pointer-events:none;
}}
.rh-toprow {{display:flex;justify-content:space-between;align-items:flex-start;}}
.rh-badge {{
  display:inline-flex;align-items:center;gap:6px;
  background:rgba(63,185,80,0.08);border:1px solid rgba(63,185,80,0.2);
  border-radius:20px;padding:4px 10px;margin-bottom:10px;
}}
.rh-badge-dot {{
  width:6px;height:6px;background:#3FB950;border-radius:50%;
  box-shadow:0 0 6px #3FB950;
  animation:hb 2s ease-in-out infinite;
}}
@keyframes hb{{0%,100%{{box-shadow:0 0 4px #3FB950;}}50%{{box-shadow:0 0 10px #3FB950;}}}}
.rh-badge-text {{font-size:0.68rem;color:#3FB950;font-family:'JetBrains Mono',monospace;font-weight:500;letter-spacing:0.05em;}}
.rh-title {{font-size:1.35rem;font-weight:700;color:#E6EDF3;letter-spacing:-0.02em;margin:0;}}
.rh-score-label {{font-size:0.65rem;color:#8B949E;text-transform:uppercase;letter-spacing:0.08em;font-family:'JetBrains Mono',monospace;}}
.rh-score-val {{font-size:2.2rem;font-weight:700;color:{vuln_color};font-family:'JetBrains Mono',monospace;line-height:1;}}
.rh-grid {{
  display:grid;grid-template-columns:repeat(4,1fr);
  gap:1px;background:rgba(255,255,255,0.06);
  border-radius:8px;overflow:hidden;margin-top:20px;
}}
.rh-cell {{
  background:#161B22;padding:14px 16px;
}}
.rh-cell-val {{font-size:1.5rem;font-weight:700;color:#E6EDF3;font-family:'JetBrains Mono',monospace;line-height:1;}}
.rh-cell-label {{font-size:0.68rem;color:#8B949E;margin-top:4px;font-family:'Inter',sans-serif;}}
@media(prefers-reduced-motion:reduce){{.rh-badge-dot{{animation:none!important;}}}}
</style>
<div class="rh-wrap">
  <div class="rh-toprow">
    <div>
      <div class="rh-badge">
        <div class="rh-badge-dot"></div>
        <span class="rh-badge-text">LIVE · MONITORING</span>
      </div>
      <div class="rh-title">Cascade Risk Radar</div>
    </div>
    <div style="text-align:right;">
      <div class="rh-score-label">Network Vulnerability</div>
      <div class="rh-score-val">{vuln_pct}%</div>
    </div>
  </div>
  <div class="rh-grid">
    <div class="rh-cell">
      <div class="rh-cell-val">{stats['total_nodes']}</div>
      <div class="rh-cell-label">Tracked Entities</div>
    </div>
    <div class="rh-cell">
      <div class="rh-cell-val">{stats['total_rels']}</div>
      <div class="rh-cell-label">Dependencies</div>
    </div>
    <div class="rh-cell">
      <div class="rh-cell-val" style="color:{'#F85149' if active_incidents>0 else '#3FB950'};">{active_incidents}</div>
      <div class="rh-cell-label">Active Incidents</div>
    </div>
    <div class="rh-cell">
      <div class="rh-cell-val" style="color:{'#D4A017' if spof_count>0 else '#3FB950'};">{spof_count}</div>
      <div class="rh-cell-label">Single Points of Failure</div>
    </div>
  </div>
</div>
"""
    components.html(radar_html, height=220, scrolling=False)

# ──────────────────────────────────────────────
# Tabs
# ──────────────────────────────────────────────
tab1, tab2, tab3, tab4 = st.tabs([
    "Graph View",
    "Risk Dashboard",
    "Inventory",
    "Cypher Explorer",
])


# ── Tab 1: Graph View ─────────────────────────
with tab1:
    st.markdown("""
<div style="font-family:'Inter',sans-serif;font-size:0.7rem;font-weight:600;
  text-transform:uppercase;letter-spacing:0.08em;color:#484F58;margin-bottom:16px;">
  Network Topology</div>
""", unsafe_allow_html=True)

    # Legend
    legend_items = [
        ("●", "#58A6FF", "Supplier"),
        ("♦", "#D4A017", "Component"),
        ("★", "#3FB950", "Manufacturer"),
        ("■", "#8B949E", "Region"),
        ("▲", "#F85149", "Risk Event"),
    ]
    legend_html = '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px;">'
    for sym, color, label in legend_items:
        legend_html += f"""
<div style="display:flex;align-items:center;gap:5px;
  background:#161B22;border:1px solid rgba(255,255,255,0.06);
  border-radius:5px;padding:4px 10px;">
  <span style="color:{color};font-size:0.7rem;">{sym}</span>
  <span style="font-family:'Inter',sans-serif;font-size:0.72rem;color:#8B949E;">{label}</span>
</div>"""
    legend_html += "</div>"
    st.markdown(legend_html, unsafe_allow_html=True)

    view_options = st.multiselect(
        "Filter relationship types",
        ["SUPPLIES_TO", "PRODUCES", "DEPENDS_ON", "LOCATED_IN", "AFFECTED_BY"],
        default=["SUPPLIES_TO", "PRODUCES", "AFFECTED_BY"],
    )

    if view_options:
        rel_filter = "|".join(view_options)
        records = run_query(f"""
            MATCH (a)-[r:{rel_filter}]->(b)
            RETURN id(a) AS src_id, a.name AS src_name, labels(a)[0] AS src_label,
                   type(r) AS rel_type,
                   id(b) AS tgt_id, b.name AS tgt_name, labels(b)[0] AS tgt_label
            LIMIT 80
        """)
        if records:
            nodes, edges = build_agraph_nodes_edges(records)
            agraph(nodes=nodes, edges=edges, config=graph_config(580))
        else:
            st.info("No data found. Run: `python scripts/seed_graph.py`")
    else:
        st.info("Select at least one relationship type to visualize.")


# ── Tab 2: Risk Dashboard ─────────────────────
with tab2:
    st.markdown("""
<div style="font-family:'Inter',sans-serif;font-size:0.7rem;font-weight:600;
  text-transform:uppercase;letter-spacing:0.08em;color:#484F58;margin-bottom:16px;">
  Risk Analysis</div>
""", unsafe_allow_html=True)

    col1, col2 = st.columns(2, gap="medium")
    with col1:
        st.markdown("""
<div style="font-size:0.78rem;font-weight:600;color:#E6EDF3;
  font-family:'Inter',sans-serif;margin-bottom:8px;">Highest Risk Suppliers</div>
""", unsafe_allow_html=True)
        high_risk = run_query("""
            MATCH (s:Supplier)
            WHERE s.risk_score IS NOT NULL
            OPTIONAL MATCH (s)-[:LOCATED_IN]->(g:GeographicRegion)
            RETURN s.name AS Supplier, s.country AS Country,
                   s.tier AS Tier,
                   round(s.risk_score * 100) AS `Risk Score (%)`,
                   g.name AS Region
            ORDER BY s.risk_score DESC LIMIT 5
        """)
        if high_risk:
            st.dataframe(high_risk, use_container_width=True, hide_index=True)

    with col2:
        st.markdown("""
<div style="font-size:0.78rem;font-weight:600;color:#E6EDF3;
  font-family:'Inter',sans-serif;margin-bottom:8px;">Geographic Concentration</div>
""", unsafe_allow_html=True)
        geo_risk = run_query("""
            MATCH (s:Supplier)-[:LOCATED_IN]->(g:GeographicRegion)
            WITH g, count(s) AS supplier_count, avg(s.risk_score) AS avg_risk,
                 collect(s.name) AS suppliers
            RETURN g.name AS Region,
                   supplier_count AS Suppliers,
                   round(avg_risk * 100) AS `Avg Risk (%)`,
                   suppliers AS `Supplier List`
            ORDER BY avg_risk DESC
        """)
        if geo_risk:
            st.dataframe(geo_risk, use_container_width=True, hide_index=True)

    st.markdown("<hr/>", unsafe_allow_html=True)
    st.markdown("""
<div style="font-size:0.78rem;font-weight:600;color:#E6EDF3;
  font-family:'Inter',sans-serif;margin-bottom:8px;">Active Risk Event Impacts</div>
""", unsafe_allow_html=True)
    event_impacts = run_query("""
        MATCH (s:Supplier)-[r:AFFECTED_BY]->(e:RiskEvent)
        WHERE r.is_currently_active = true
        RETURN s.name AS Supplier, e.name AS `Risk Event`,
               e.event_type AS `Type`, e.severity AS Severity,
               r.impact_level AS `Impact`,
               r.estimated_recovery_days AS `Recovery (days)`,
               r.production_impact_percentage AS `Production Impact (%)`
        ORDER BY r.production_impact_percentage DESC
    """)
    if event_impacts:
        st.dataframe(event_impacts, use_container_width=True, hide_index=True)


# ── Tab 3: Inventory ─────────────────────────
with tab3:
    st.markdown("""
<div style="font-family:'Inter',sans-serif;font-size:0.7rem;font-weight:600;
  text-transform:uppercase;letter-spacing:0.08em;color:#484F58;margin-bottom:16px;">
  Component & Supplier Inventory</div>
""", unsafe_allow_html=True)

    col1, col2 = st.columns(2, gap="medium")
    with col1:
        st.markdown("""
<div style="font-size:0.78rem;font-weight:600;color:#E6EDF3;
  font-family:'Inter',sans-serif;margin-bottom:8px;">Critical Components</div>
""", unsafe_allow_html=True)
        critical = run_query("""
            MATCH (c:Component)
            OPTIONAL MATCH (s:Supplier)-[:PRODUCES]->(c)
            RETURN c.name AS Component, c.criticality AS Criticality,
                   c.lead_time_days AS `Lead Time (days)`,
                   c.has_substitute AS `Has Substitute`,
                   count(s) AS `Known Suppliers`
            ORDER BY CASE c.criticality
                WHEN 'CRITICAL' THEN 1 WHEN 'HIGH' THEN 2 WHEN 'MEDIUM' THEN 3 ELSE 4 END
        """)
        if critical:
            st.dataframe(critical, use_container_width=True, hide_index=True)

    with col2:
        st.markdown("""
<div style="font-size:0.78rem;font-weight:600;color:#E6EDF3;
  font-family:'Inter',sans-serif;margin-bottom:8px;">Supplier Capabilities</div>
""", unsafe_allow_html=True)
        capabilities = run_query("""
            MATCH (s:Supplier)
            RETURN s.name AS Supplier, s.tier AS Tier, s.country AS Country,
                   size(s.capabilities) AS `Capability Count`,
                   s.capabilities AS Capabilities
            ORDER BY s.tier, s.risk_score DESC
        """)
        if capabilities:
            st.dataframe(capabilities, use_container_width=True, hide_index=True)


# ── Tab 4: Cypher Explorer ────────────────────
with tab4:
    st.markdown("""
<div style="font-family:'Inter',sans-serif;font-size:0.7rem;font-weight:600;
  text-transform:uppercase;letter-spacing:0.08em;color:#484F58;margin-bottom:4px;">
  Cypher Query Explorer</div>
<div style="font-size:0.82rem;color:#8B949E;font-family:'Inter',sans-serif;margin-bottom:16px;">
  Run read-only Cypher queries against the graph. Phase 3 will generate these from natural language.
</div>
""", unsafe_allow_html=True)

    PRESET_QUERIES = {
        "Select a preset...": "",
        "All nodes by label": "MATCH (n) RETURN labels(n)[0] AS label, n.name AS name LIMIT 30",
        "Sole-source suppliers (SPOFs)": """MATCH (s:Supplier)-[r:SUPPLIES_TO]->(m:Manufacturer)
WHERE r.is_sole_source = true
RETURN s.name AS supplier, s.risk_score, r.component, m.name AS manufacturer""",
        "3-hop cascade from TSMC": """MATCH (s:Supplier {name: 'TSMC'})-[:PRODUCES]->(c:Component)
MATCH path = (c)-[:DEPENDS_ON*0..3]->(upstream:Component)
RETURN s.name AS trigger, [n IN nodes(path) | n.name] AS cascade_chain
LIMIT 20""",
        "No-alternative suppliers": """MATCH (s:Supplier)-[p:PRODUCES]->(c:Component)
WHERE p.alternative_sources = 0
RETURN s.name AS sole_supplier, c.name AS component,
       c.criticality, s.risk_score
ORDER BY s.risk_score DESC""",
        "Active risk impacts": """MATCH (s:Supplier)-[r:AFFECTED_BY]->(e:RiskEvent)
WHERE e.is_ongoing = true AND r.is_currently_active = true
RETURN e.name AS event, e.severity, s.name AS supplier,
       r.production_impact_percentage AS impact_pct,
       r.estimated_recovery_days AS recovery_days
ORDER BY r.production_impact_percentage DESC""",
    }

    preset = st.selectbox("Load preset query", list(PRESET_QUERIES.keys()))
    query = st.text_area("Cypher Query", value=PRESET_QUERIES[preset],
        height=130, placeholder="MATCH (n) RETURN n LIMIT 10")

    col1, col2 = st.columns([1, 5])
    with col1:
        run_btn = st.button("Run Query", type="primary")
    with col2:
        st.caption("Read-only environment · CREATE / DELETE / SET / MERGE are blocked")

    if run_btn and query.strip():
        dangerous = ["CREATE", "DELETE", "SET", "REMOVE", "MERGE", "DROP"]
        if any(kw in query.upper() for kw in dangerous):
            st.error("Write operations are not permitted in the explorer.")
        else:
            try:
                results = run_query(query)
                if results:
                    st.success(f"{len(results)} rows returned")
                    st.dataframe(results, use_container_width=True, hide_index=True)
                else:
                    st.info("Query returned no results.")
            except Exception as e:
                st.error(f"Query error: {e}")
                st.caption("Tip: Use the Neo4j Browser at http://localhost:7474 to debug Cypher.")


# ──────────────────────────────────────────────
# Footer
# ──────────────────────────────────────────────
st.markdown("""
<hr/>
<div style="text-align:center;font-family:'Inter',sans-serif;font-size:0.72rem;color:#484F58;">
  ChainGuard · Phase 1 of 5 · Neo4j Community + GDS · Streamlit 1.46
</div>
""", unsafe_allow_html=True)
