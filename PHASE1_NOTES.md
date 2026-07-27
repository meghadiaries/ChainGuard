# Phase 1 — Build Notes & Progress Log

> This file tracks everything done, why each decision was made, and what to explain in interviews.
> Updated continuously as we build.

---

## Sub-Phase Structure

| Sub-Phase | Topic | Status |
|-----------|-------|--------|
| **1A** | Graph Ontology — understanding nodes, edges, properties | ✅ Built + explained |
| **1B** | Neo4j Constraints & Indexes — schema enforcement | ✅ Built + explained |
| **1C** | Docker Infrastructure — containers, health checks, networking | ✅ Running |
| **1D** | Seed Data & MERGE Idempotency — what's in the graph | ✅ Seeded (34 relationships) |
| **1E** | Premium UI Rebuild — dark theme, Plotly charts, 5 tabs | ✅ Complete |
| **1F** | Graph Viewer Overhaul — Neo4j Bloom-grade exploration tool | ✅ Complete |

*Last updated: Phase 1F complete — Professional graph explorer with 7 modular components*

---

## Sub-Phase 1A — Graph Ontology

### What is a Property Graph?
A property graph has 3 things:
- **Nodes** — entities (things). Each node has a *label* (its type) and *properties* (its data).
- **Relationships** — connections between nodes. Each relationship has a *type* and can also carry *properties*.
- **Properties** — key-value pairs on both nodes and relationships.

Think of it like this:
```
(TSMC: Supplier {risk_score: 0.72}) -[:SUPPLIES_TO {is_sole_source: true}]-> (Apple Inc: Manufacturer)
```
- `TSMC` is a node with label `Supplier` and property `risk_score = 0.72`
- `Apple Inc` is a node with label `Manufacturer`
- `SUPPLIES_TO` is the relationship between them, with property `is_sole_source = true`

### Why NOT a Relational (SQL) Database?
Supply chains have **variable-depth relationships**. Example:
- "Find all upstream suppliers that affect Apple's iPhone production"
- In SQL: you'd need to write recursive CTEs or do N self-joins — and you'd have to know the depth in advance
- In Neo4j Cypher: `MATCH path = (:Manufacturer {name:'Apple Inc'})<-[:SUPPLIES_TO*1..5]-(s:Supplier) RETURN s`
- This is O(k×d) where k=avg neighbors, d=depth. SQL equivalent is O(n) per join level.

### The 5 Node Types (Why These?)

| Node | Real-world Meaning | Key Property | Interview Point |
|------|-------------------|--------------|-----------------|
| `Supplier` | Company that makes/provides something | `risk_score`, `tier` | Tier = graph distance from Manufacturer, not just a stored number |
| `Component` | A part, material, or chemical | `criticality`, `has_substitute` | CRITICAL + no substitute = SPOF |
| `Manufacturer` | Final assembler (Apple, Tesla) | `capacity_units_per_month` | Tier-0 node — leaf in the supplier graph |
| `GeographicRegion` | A physical area (East Asia, Eastern Europe) | `risk_factors` | Regional risks propagate to ALL suppliers LOCATED_IN that region |
| `RiskEvent` | A disruption (earthquake, geopolitical) | `severity`, `is_ongoing` | Separating event from its impact on each supplier = edge property design |

### The 5 Relationship Types (Why These?)

| Relationship | From → To | Key Edge Property | Design Decision |
|-------------|-----------|-------------------|----------------|
| `SUPPLIES_TO` | Supplier → Manufacturer | `is_sole_source`, `volume_percentage` | Volume % lets partial dependency modeling (65% from Foxconn, 35% other) |
| `PRODUCES` | Supplier → Component | `alternative_sources`, `market_share_percentage` | `alternative_sources = 0` → global monopoly = extreme SPOF |
| `DEPENDS_ON` | Component → Component | `dependency_type`, `is_bottleneck` | Enables BOM (Bill of Materials) cascade analysis via `*1..5` depth traversal |
| `LOCATED_IN` | Supplier/Manufacturer → GeographicRegion | `facility_type`, `is_primary_location` | Regional risk inherited by all entities LOCATED_IN a high-risk region |
| `AFFECTED_BY` | Supplier/Region → RiskEvent | `impact_level`, `estimated_recovery_days` | Same event = different impacts on different suppliers (on the edge, not the node) |

### Key Design Decision — Impact on Edge, Not Node
Why is `estimated_recovery_days` on the `AFFECTED_BY` *relationship*, not on the `Supplier` *node*?
- **Because**: TSMC and Foxconn are both in East Asia and both affected by Taiwan Strait Tension, but TSMC takes 180 days to recover while Foxconn takes 120.
- If we put `recovery_days` on the Supplier node, we can only store ONE value — but a supplier can be affected by MULTIPLE events with different recovery times.
- Edge property = per-entity, per-event impact → the right model.

---

## Sub-Phase 1B — Neo4j Constraints & Indexes

### What is a Constraint?
A constraint is a rule the database enforces at write time. If you try to violate it, the write fails with an error.

```cypher
CREATE CONSTRAINT supplier_name IF NOT EXISTS
  FOR (s:Supplier) REQUIRE s.name IS UNIQUE;
```
This means: **no two Supplier nodes can have the same `name`**. If you try `MERGE (s:Supplier {name: 'TSMC'})` twice, the second call finds the existing node instead of creating a duplicate.

**Interview point**: Uniqueness constraints in Neo4j automatically create a B-tree index on the constrained property. You get both data integrity + query performance in one statement.

### What is an Index?
An index is a secondary data structure that makes lookups fast. Without an index:
- `MATCH (s:Supplier {name: 'TSMC'})` → full scan of ALL Supplier nodes → O(n)
- With index on `name` → B-tree lookup → O(log n)

### Indexes Created in This Project
| Index | Type | On | Purpose |
|-------|------|----|---------|
| Auto (from constraints) | B-tree | `Supplier.name`, `Component.name`, etc. | Fast exact lookups by name |
| `supplier_risk` | Composite B-tree | `(Supplier.country, Supplier.risk_score)` | Fast "all high-risk suppliers in Taiwan" queries |
| `component_criticality` | B-tree | `Component.criticality` | Fast "all CRITICAL components" queries |
| `entity_search` | Full-text (Lucene) | `Supplier.name`, `Component.name`, `Manufacturer.name` | Natural language search ("find suppliers with 'chemical' in name") |

### Full-Text Index — Why It Matters for Phase 2
In Phase 2, LLM extraction will produce entity names like "Taiwan Semiconductor" (instead of our canonical "TSMC"). The full-text index lets us search for partial/fuzzy matches before doing expensive embedding-based similarity.

---

## Sub-Phase 1C — Docker Infrastructure

### What is Docker?
Docker packages your application + its dependencies + its OS libraries into a **container** — an isolated, reproducible unit that runs the same way on any machine.

**Interview point (OS fundamentals)**: Docker containers use Linux kernel features:
- **cgroups** — limit CPU/memory per container
- **namespaces** — isolate filesystem, network, and process space
- **Union filesystem** — layers of read-only image + read-write container layer

### What is Docker Compose?
Docker Compose orchestrates multiple containers as a single application. Our `docker-compose.yml` defines:

```
Neo4j container ←→ sckg-net bridge network ←→ Streamlit container
     ↓                                               ↓
neo4j_data volume                            ./app bind mount
(persists graph)                             (live code reload)
```

### Health Checks — The Key Interview Topic
```yaml
healthcheck:
  test: ["CMD", "cypher-shell", "-u", "neo4j", "-p", "changeme123", "RETURN 1"]
  interval: 10s
  timeout: 5s
  retries: 5
  start_period: 30s
```
- Every 10 seconds, Docker runs `cypher-shell ... RETURN 1` inside the Neo4j container
- If it succeeds: Neo4j is **healthy**
- If it fails 5 times in a row: Neo4j is **unhealthy** → Docker can restart it
- Streamlit won't start until Neo4j is healthy (`depends_on: condition: service_healthy`)
- **Interview answer**: "This is exactly how Kubernetes liveness and readiness probes work"

### Named Volumes — Data Persistence
```yaml
volumes:
  neo4j_data:   # graph database files
  neo4j_logs:   # server logs
```
Named volumes are stored on the host at `C:\ProgramData\docker\volumes\`. They survive `docker compose down` — your graph data is NOT lost. Only `docker compose down -v` deletes volumes.

### Bridge Network — Service Discovery
```yaml
networks:
  sckg-net:
    driver: bridge
```
- Both containers join `sckg-net`
- Within the network, containers find each other by **service name** (not IP address)
- So Streamlit connects to Neo4j using `bolt://neo4j:7687` — `neo4j` resolves to the container's IP via Docker's embedded DNS
- **Interview answer**: "In production this would be Kubernetes service DNS or a service registry like Consul"

---

## Sub-Phase 1D — Seed Data & MERGE Idempotency

### What Was Seeded?
- **9 Suppliers**: TSMC, Samsung Foundry, Foxconn, Corning, Neon Gas Corp, Sumitomo Chemical, ASML, Rare Earth Mining Co, Livent Corp
- **8 Components**: A16 Bionic Chip, OLED Display Panel, Gorilla Glass, Semiconductor-Grade Neon, Photoresist, Lithium Battery Cell, EUV Lithography Machine, Rare Earth Magnets
- **3 Manufacturers**: Apple Inc, Samsung Electronics, Tesla Inc
- **5 Geographic Regions**: East Asia, Eastern Europe, North America, Western Europe, China
- **5 Risk Events**: Taiwan Strait Tension, Ukraine Neon Disruption, Japan Earthquake, US-China Export Controls, ASML Export Restrictions
- **34 Relationships** across all 5 types

### What is MERGE?
`MERGE` = "find or create". It's Neo4j's idempotent write operation.

```cypher
MERGE (s:Supplier {name: 'TSMC'})
SET s.risk_score = 0.72
```
- First run: creates the node, sets risk_score
- Second run: finds existing node, updates risk_score
- Result: **same graph state regardless of how many times you run it**

**Why this matters**: When the Phase 2 ingestion pipeline processes the same article twice (e.g., a re-run after a crash), MERGE ensures no duplicate nodes are created. This is the same concept as `upsert` in Postgres or `PUT` semantics in REST APIs.

### Key SPOF (Single Point of Failure) in the Seed Data
The most interview-worthy piece of data:
```
TSMC -[SUPPLIES_TO {is_sole_source: true, volume_percentage: 100}]-> Apple Inc
TSMC -[PRODUCES {alternative_sources: 0, market_share_percentage: 100}]-> A16 Bionic Chip
```
- TSMC is the ONLY producer of Apple's A16 chip
- No alternative sources exist globally
- TSMC is also directly affected by Taiwan Strait Tension (40% production impact)
- The A16 chip DEPENDS_ON Semiconductor-Grade Neon, which is produced by Neon Gas Corp in Ukraine
- Neon Gas Corp is AFFECTED_BY the Ukraine Neon Supply Disruption (80% production impact)
- **Full cascade**: Ukraine conflict → Neon Gas Corp → Semiconductor-Grade Neon → A16 Bionic Chip → Apple iPhone

This 4-hop cascade is exactly what Phase 3's Text-to-Cypher agent will surface from a natural language question.

---

## Sub-Phase 1E — Premium UI Rebuild

### Problems with Original UI
- Plain Streamlit default styling — no visual hierarchy
- No charts — raw dataframes aren't scannable
- Graph visualization too cluttered with no explanation
- No "what does this mean" context for someone learning the system

### What the Rebuilt UI Will Have
- Dark professional theme with custom CSS
- Plotly charts: risk bar chart, geographic concentration chart, cascade depth visualization
- Proper graph legend and node type explanation
- "Interview Insight" expanders on each section explaining the CS concept
- Animated metrics and color-coded risk levels
- Step-by-step "How the graph works" onboarding section

### UI Design Decisions
- Color scheme: Dark navy (#0f1117) base, accent blue (#4C9BE8), danger red (#FF4B4B)
- Font: System default (Streamlit handles this) but with custom weight/size overrides
- Charts: Plotly (interactive, professional) over Streamlit native charts
- Risk color scale: green (0-0.3) → yellow (0.3-0.6) → orange (0.6-0.8) → red (0.8-1.0)

---

## Cypher Queries to Know for Interviews

```cypher
-- 1. Basic: all nodes by type
MATCH (n) RETURN labels(n)[0] AS label, count(n) AS count

-- 2. Find all single points of failure
MATCH (s:Supplier)-[r:SUPPLIES_TO]->(m:Manufacturer)
WHERE r.is_sole_source = true
RETURN s.name, s.risk_score, r.component, m.name

-- 3. Cascade impact from a supplier failure (3 hops)
MATCH (s:Supplier {name: 'TSMC'})-[:PRODUCES]->(c:Component)
MATCH path = (c)<-[:DEPENDS_ON*0..3]-(downstream:Component)
RETURN s.name AS trigger, [n IN nodes(path) | n.name] AS cascade

-- 4. Geographic risk concentration
MATCH (s:Supplier)-[:LOCATED_IN]->(g:GeographicRegion)
WITH g, count(s) AS suppliers, avg(s.risk_score) AS avg_risk
RETURN g.name, suppliers, round(avg_risk * 100) AS avg_risk_pct
ORDER BY avg_risk DESC

-- 5. Components with no alternatives (global bottlenecks)
MATCH (s:Supplier)-[p:PRODUCES]->(c:Component)
WHERE p.alternative_sources = 0
RETURN c.name, c.criticality, s.name AS sole_producer, s.risk_score
ORDER BY s.risk_score DESC
```

---

## Files Created in Phase 1

| File | Lines | Purpose |
|------|-------|---------|
| `models/ontology.py` | ~180 | Pydantic node schemas |
| `models/relationships.py` | ~267 | Pydantic edge schemas |
| `neo4j/constraints.cypher` | ~35 | DB schema enforcement |
| `docker-compose.yml` | ~110 | Service orchestration |
| `Dockerfile.streamlit` | ~30 | Container build |
| `requirements.txt` | ~35 | Pinned dependencies |
| `scripts/seed_graph.py` | ~310 | Graph seeding script |
| `app/db.py` | ~65 | Neo4j connection manager |
| `app/main.py` | ~260 | Streamlit UI (v1 — being rebuilt) |

---

## Interview Answers — Phase 1 Only

**Q: Why Neo4j over Postgres?**
> "Supply chains have variable-depth relationships — a 3-hop cascade query is one line in Cypher (`MATCH ()-[:DEPENDS_ON*1..3]->()`) versus a recursive CTE in SQL. Neo4j also uses index-free adjacency — O(1) neighbor lookup per node vs. O(log n) index scan per join in a relational DB."

**Q: What's a property graph vs a relational graph?**
> "In a relational DB, relationships are implicit — foreign keys in junction tables. In a property graph, relationships are explicit, named, directional, and carry their own typed properties. This eliminates N junction tables and makes graph traversal queries readable and fast."

**Q: How do you ensure data integrity in Neo4j?**
> "Uniqueness constraints — they're enforced at write time and automatically create B-tree indexes. All writes use MERGE, which is idempotent — same as upsert in Postgres. Write transactions are ACID-compliant in Neo4j."

**Q: Explain your Docker setup.**
> "Neo4j and Streamlit run in separate containers on a bridge network. They discover each other by Docker DNS service name — no hardcoded IPs. Neo4j has a liveness probe (health check) that runs cypher-shell every 10 seconds. Streamlit only starts after Neo4j passes 3 consecutive health checks — same as Kubernetes readiness probes. Graph data persists in a named volume independent of the container lifecycle."

---

*Last updated: Phase 1E UI rebuild in progress*
