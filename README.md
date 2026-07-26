# Supply Chain Knowledge Graph

> An interview-architected, LLM-powered knowledge graph system for supply chain risk analysis.
> Built with Neo4j · LangGraph · Pydantic · Streamlit · Docker

## Architecture

```
Unstructured Reports → LLM Extraction → Neo4j Graph → Text-to-Cypher Agent → Streamlit UI
```

## Phases

| Phase | What | Status |
|-------|------|--------|
| 1 | Graph Schema + Docker Infrastructure | ✅ Complete |
| 2 | LLM Ingestion Pipeline | 🔲 Next |
| 3 | Text-to-Cypher Agent (Self-Correcting) | 🔲 Planned |
| 4 | Multi-Agent Orchestration | 🔲 Stretch |
| 5 | Evaluation + Production UI | 🔲 Planned |

## Quick Start — Phase 1

### Prerequisites
- Docker Desktop installed and running
- Python 3.11+

### 1. Clone and set up environment
```bash
cd supply-chain-kg
cp .env.example .env
# Edit .env if needed (defaults work for local Docker)
```

### 2. Start services
```bash
docker compose up -d
docker compose ps   # verify: both services should show "healthy"
```

### 3. Seed the graph
```bash
# Install dependencies locally (for running scripts)
pip install -r requirements.txt

# Seed Neo4j with sample supply chain data
python scripts/seed_graph.py
```

### 4. Open the UI
- **Streamlit app**: http://localhost:8501
- **Neo4j Browser**: http://localhost:7474 (user: `neo4j`, password: `changeme123`)

## Verification

After seeding, run these Cypher queries in Neo4j Browser to verify:

```cypher
-- Count all nodes by label
MATCH (n) RETURN labels(n)[0] AS label, count(n) AS count

-- Find single points of failure
MATCH (s:Supplier)-[r:SUPPLIES_TO]->(m:Manufacturer)
WHERE r.is_sole_source = true
RETURN s.name, r.component, m.name

-- 3-hop cascade from TSMC
MATCH path = (:Supplier {name:'TSMC'})-[:PRODUCES]->(:Component)-[:DEPENDS_ON*0..3]->(:Component)
RETURN [n IN nodes(path) | n.name] AS cascade
```

## Project Structure

```
supply-chain-kg/
├── docker-compose.yml          # Service orchestration
├── Dockerfile.streamlit        # Streamlit container
├── requirements.txt            # Python dependencies
├── .env.example                # Environment template
│
├── models/
│   ├── ontology.py             # Pydantic node schemas
│   └── relationships.py        # Pydantic edge schemas
│
├── neo4j/
│   └── constraints.cypher      # DB constraints + indexes
│
├── scripts/
│   └── seed_graph.py           # Graph seeding script
│
├── app/
│   ├── main.py                 # Streamlit UI
│   └── db.py                   # Neo4j connection + queries
│
├── ingestion/                  # Phase 2: LLM extraction
├── agent/                      # Phase 3: LangGraph agent
├── eval/                       # Phase 5: Evaluation harness
└── tests/                      # Test suite
```

## Interview Quick Reference

| Topic | This project's example |
|-------|----------------------|
| **Graph vs SQL** | "Supply chain cascade = `MATCH ()-[:DEPENDS_ON*3]->()` vs 3-level recursive CTE" |
| **Docker/OS** | "Health checks = liveness probes; bridge network = namespace isolation" |
| **Idempotency** | "All writes use MERGE — running seed script 10x = same result as 1x" |
| **Self-correction** | "Phase 3 agent: generate → execute → catch error → repair → retry (3 attempts)" |
| **Security** | "Read-only sandbox + keyword denylist prevents prompt injection into Cypher" |
