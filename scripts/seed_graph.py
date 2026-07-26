"""
scripts/seed_graph.py
=====================
Seeds Neo4j with a realistic mini supply chain graph.

This script does 3 things:
  1. Applies schema constraints (from neo4j/constraints.cypher)
  2. Creates ~20 nodes representing real supply chain entities
  3. Creates ~18 relationships between them

Data model used:
  Tier 1 Suppliers → Manufacturers (direct suppliers)
  Tier 2 Suppliers → Tier 1 Suppliers
  Tier 3 Suppliers → Tier 2 Suppliers
  All Suppliers/Manufacturers → GeographicRegion (LOCATED_IN)
  Suppliers/Regions → RiskEvents (AFFECTED_BY)
  Suppliers → Components (PRODUCES)
  Components → Components (DEPENDS_ON)

Run:
  # With Neo4j running locally:
  python scripts/seed_graph.py

  # With Docker Compose:
  docker compose exec streamlit python scripts/seed_graph.py

Interview talking point — MERGE vs CREATE:
  All writes use MERGE, not CREATE. MERGE is idempotent: it creates the node/
  relationship only if it doesn't already exist. Running this script 10 times
  produces the same graph as running it once. This is essential for pipeline
  reliability — same as 'INSERT OR REPLACE' in SQLite or 'upsert' in Postgres.
"""

import os
import sys
from pathlib import Path

from neo4j import GraphDatabase
from neo4j.exceptions import ServiceUnavailable, AuthError
from rich.console import Console
from rich.table import Table
from rich import print as rprint

console = Console()

# ──────────────────────────────────────────────
# Connection config (read from environment)
# ──────────────────────────────────────────────
NEO4J_URI      = os.getenv("NEO4J_URI",      "bolt://localhost:7687")
NEO4J_USER     = os.getenv("NEO4J_USER",     "neo4j")
NEO4J_PASSWORD = os.getenv("NEO4J_PASSWORD", "changeme123")


# ──────────────────────────────────────────────
# Seed Data
# ──────────────────────────────────────────────

SUPPLIERS = [
    # Tier 1 — Direct suppliers to final manufacturers
    {
        "name": "TSMC",
        "country": "Taiwan",
        "tier": 1,
        "risk_score": 0.72,
        "capabilities": ["3nm_chips", "5nm_chips", "7nm_chips"],
        "annual_revenue_usd": 69_000_000_000,
        "employee_count": 73_000,
        "founded_year": 1987,
    },
    {
        "name": "Samsung Foundry",
        "country": "South Korea",
        "tier": 1,
        "risk_score": 0.42,
        "capabilities": ["5nm_chips", "DRAM", "NAND_flash"],
        "annual_revenue_usd": 236_000_000_000,
        "employee_count": 270_000,
        "founded_year": 1969,
    },
    {
        "name": "Foxconn",
        "country": "Taiwan",
        "tier": 1,
        "risk_score": 0.55,
        "capabilities": ["PCB_assembly", "final_assembly", "component_testing"],
        "annual_revenue_usd": 222_000_000_000,
        "employee_count": 1_100_000,
        "founded_year": 1974,
    },
    {
        "name": "Corning",
        "country": "USA",
        "tier": 1,
        "risk_score": 0.18,
        "capabilities": ["gorilla_glass", "optical_fiber", "specialty_glass"],
        "annual_revenue_usd": 14_000_000_000,
        "employee_count": 62_000,
        "founded_year": 1851,
    },
    # Tier 2 — Suppliers to Tier 1
    {
        "name": "Neon Gas Corp",
        "country": "Ukraine",
        "tier": 2,
        "risk_score": 0.91,
        "capabilities": ["semiconductor_grade_neon", "krypton", "xenon"],
        "annual_revenue_usd": 500_000_000,
        "employee_count": 2_000,
        "founded_year": 1994,
    },
    {
        "name": "Sumitomo Chemical",
        "country": "Japan",
        "tier": 2,
        "risk_score": 0.28,
        "capabilities": ["photoresists", "CMP_slurries", "specialty_chemicals"],
        "annual_revenue_usd": 12_000_000_000,
        "employee_count": 33_000,
        "founded_year": 1913,
    },
    {
        "name": "ASML",
        "country": "Netherlands",
        "tier": 2,
        "risk_score": 0.62,
        "capabilities": ["EUV_lithography_machines", "DUV_lithography_machines"],
        "annual_revenue_usd": 27_000_000_000,
        "employee_count": 42_000,
        "founded_year": 1984,
    },
    # Tier 3 — Raw material suppliers
    {
        "name": "Rare Earth Mining Co",
        "country": "China",
        "tier": 3,
        "risk_score": 0.83,
        "capabilities": ["neodymium", "dysprosium", "lanthanum", "cerium"],
        "annual_revenue_usd": 2_000_000_000,
        "employee_count": 15_000,
        "founded_year": 2005,
    },
    {
        "name": "Livent Corp",
        "country": "USA",
        "tier": 3,
        "risk_score": 0.35,
        "capabilities": ["battery_grade_lithium", "lithium_carbonate"],
        "annual_revenue_usd": 840_000_000,
        "employee_count": 2_400,
        "founded_year": 1989,
    },
]

COMPONENTS = [
    {
        "name": "A16 Bionic Chip",
        "category": "semiconductor",
        "criticality": "CRITICAL",
        "lead_time_days": 90,
        "has_substitute": False,
        "unit_cost_usd": 110.0,
    },
    {
        "name": "OLED Display Panel",
        "category": "display",
        "criticality": "HIGH",
        "lead_time_days": 60,
        "has_substitute": True,
        "substitute_names": ["LCD Panel"],
        "unit_cost_usd": 80.0,
    },
    {
        "name": "Gorilla Glass",
        "category": "raw_material",
        "criticality": "MEDIUM",
        "lead_time_days": 30,
        "has_substitute": True,
        "substitute_names": ["Sapphire Glass", "Dragontrail Glass"],
        "unit_cost_usd": 15.0,
    },
    {
        "name": "Semiconductor-Grade Neon",
        "category": "chemical",
        "criticality": "CRITICAL",
        "lead_time_days": 120,
        "has_substitute": False,
        "unit_cost_usd": 500.0,
    },
    {
        "name": "Photoresist",
        "category": "chemical",
        "criticality": "HIGH",
        "lead_time_days": 45,
        "has_substitute": False,
        "unit_cost_usd": 200.0,
    },
    {
        "name": "Lithium Battery Cell",
        "category": "energy",
        "criticality": "HIGH",
        "lead_time_days": 60,
        "has_substitute": False,
        "unit_cost_usd": 45.0,
    },
    {
        "name": "EUV Lithography Machine",
        "category": "capital_equipment",
        "criticality": "CRITICAL",
        "lead_time_days": 365,
        "has_substitute": False,
        "unit_cost_usd": 160_000_000.0,
    },
    {
        "name": "Rare Earth Magnets",
        "category": "raw_material",
        "criticality": "HIGH",
        "lead_time_days": 90,
        "has_substitute": True,
        "substitute_names": ["Ceramic Magnets"],
        "unit_cost_usd": 25.0,
    },
]

MANUFACTURERS = [
    {
        "name": "Apple Inc",
        "country": "USA",
        "capacity_units_per_month": 20_000_000,
        "product_lines": ["iPhone", "MacBook", "iPad", "Apple Watch"],
        "annual_revenue_usd": 383_000_000_000,
    },
    {
        "name": "Samsung Electronics",
        "country": "South Korea",
        "capacity_units_per_month": 25_000_000,
        "product_lines": ["Galaxy S", "Galaxy A", "Galaxy Tab", "SmartTV"],
        "annual_revenue_usd": 236_000_000_000,
    },
    {
        "name": "Tesla Inc",
        "country": "USA",
        "capacity_units_per_month": 150_000,
        "product_lines": ["Model 3", "Model Y", "Model S", "Cybertruck"],
        "annual_revenue_usd": 97_000_000_000,
    },
]

GEOGRAPHIC_REGIONS = [
    {
        "name": "East Asia",
        "iso_code": "ASIA-E",
        "risk_factors": ["earthquake_zone", "typhoon_corridor", "geopolitical_tension"],
        "gdp_usd_billions": 28_000.0,
    },
    {
        "name": "Eastern Europe",
        "iso_code": "EU-E",
        "risk_factors": ["political_instability", "conflict_zone"],
        "gdp_usd_billions": 2_800.0,
    },
    {
        "name": "North America",
        "iso_code": "NA",
        "risk_factors": ["hurricane_coast"],
        "gdp_usd_billions": 27_000.0,
    },
    {
        "name": "Western Europe",
        "iso_code": "EU-W",
        "risk_factors": [],
        "gdp_usd_billions": 18_000.0,
    },
    {
        "name": "China",
        "iso_code": "CN",
        "risk_factors": ["trade_sanctions", "geopolitical_tension", "regulatory_risk"],
        "gdp_usd_billions": 18_000.0,
    },
]

RISK_EVENTS = [
    {
        "name": "Taiwan Strait Tension 2024",
        "event_type": "geopolitical",
        "severity": "CRITICAL",
        "affected_region": "East Asia",
        "is_ongoing": True,
    },
    {
        "name": "Ukraine Neon Supply Disruption",
        "event_type": "geopolitical",
        "severity": "HIGH",
        "affected_region": "Eastern Europe",
        "is_ongoing": True,
    },
    {
        "name": "Japan Earthquake Q1 2024",
        "event_type": "natural_disaster",
        "severity": "MEDIUM",
        "affected_region": "East Asia",
        "is_ongoing": False,
    },
    {
        "name": "US-China Chip Export Controls",
        "event_type": "geopolitical",
        "severity": "HIGH",
        "affected_region": "China",
        "is_ongoing": True,
    },
    {
        "name": "ASML Netherlands Export Restrictions",
        "event_type": "geopolitical",
        "severity": "HIGH",
        "affected_region": "Western Europe",
        "is_ongoing": True,
    },
]

# Relationships: (source_name, target_name, rel_type, properties_dict)
RELATIONSHIPS = [
    # ── SUPPLIES_TO: Supplier → Manufacturer ────────────────────
    ("TSMC",            "Apple Inc",          "SUPPLIES_TO", {"component": "A16 Bionic Chip",    "volume_percentage": 100.0, "is_sole_source": True,  "contract_status": "active"}),
    ("Samsung Foundry", "Samsung Electronics","SUPPLIES_TO", {"component": "Exynos Chip",         "volume_percentage": 80.0,  "is_sole_source": False, "contract_status": "active"}),
    ("Foxconn",         "Apple Inc",          "SUPPLIES_TO", {"component": "Final Assembly",      "volume_percentage": 65.0,  "is_sole_source": False, "contract_status": "active"}),
    ("Corning",         "Apple Inc",          "SUPPLIES_TO", {"component": "Gorilla Glass",       "volume_percentage": 90.0,  "is_sole_source": False, "contract_status": "active"}),
    ("Corning",         "Samsung Electronics","SUPPLIES_TO", {"component": "Gorilla Glass",       "volume_percentage": 85.0,  "is_sole_source": False, "contract_status": "active"}),

    # ── PRODUCES: Supplier → Component ──────────────────────────
    ("TSMC",              "A16 Bionic Chip",           "PRODUCES", {"is_primary": True,  "alternative_sources": 0,  "market_share_percentage": 100.0}),
    ("Corning",           "Gorilla Glass",             "PRODUCES", {"is_primary": True,  "alternative_sources": 2,  "market_share_percentage": 65.0}),
    ("Neon Gas Corp",     "Semiconductor-Grade Neon",  "PRODUCES", {"is_primary": True,  "alternative_sources": 1,  "market_share_percentage": 45.0}),
    ("Sumitomo Chemical", "Photoresist",               "PRODUCES", {"is_primary": True,  "alternative_sources": 2,  "market_share_percentage": 35.0}),
    ("Samsung Foundry",   "OLED Display Panel",        "PRODUCES", {"is_primary": True,  "alternative_sources": 2,  "market_share_percentage": 50.0}),
    ("ASML",              "EUV Lithography Machine",   "PRODUCES", {"is_primary": True,  "alternative_sources": 0,  "market_share_percentage": 100.0}),
    ("Rare Earth Mining Co","Rare Earth Magnets",      "PRODUCES", {"is_primary": True,  "alternative_sources": 3,  "market_share_percentage": 60.0}),
    ("Livent Corp",       "Lithium Battery Cell",      "PRODUCES", {"is_primary": False, "alternative_sources": 5,  "market_share_percentage": 8.0}),

    # ── DEPENDS_ON: Component → Component ───────────────────────
    # The A16 chip requires neon (for lithography) and photoresist
    ("A16 Bionic Chip",  "Semiconductor-Grade Neon", "DEPENDS_ON", {"dependency_type": "requires",     "quantity_per_unit": 1, "is_bottleneck": True}),
    ("A16 Bionic Chip",  "Photoresist",              "DEPENDS_ON", {"dependency_type": "requires",     "quantity_per_unit": 1, "is_bottleneck": True}),
    # Neon is produced using EUV machines (not technically accurate but models the dependency)
    ("Semiconductor-Grade Neon", "EUV Lithography Machine", "DEPENDS_ON", {"dependency_type": "requires", "quantity_per_unit": 1, "is_bottleneck": True}),

    # ── LOCATED_IN: Supplier/Manufacturer → Region ──────────────
    ("TSMC",              "East Asia",      "LOCATED_IN", {"facility_type": "factory",      "is_primary_location": True,  "employee_count_at_site": 73000}),
    ("Samsung Foundry",   "East Asia",      "LOCATED_IN", {"facility_type": "factory",      "is_primary_location": True,  "employee_count_at_site": 120000}),
    ("Foxconn",           "East Asia",      "LOCATED_IN", {"facility_type": "factory",      "is_primary_location": True,  "employee_count_at_site": 800000}),
    ("Neon Gas Corp",     "Eastern Europe", "LOCATED_IN", {"facility_type": "factory",      "is_primary_location": True,  "employee_count_at_site": 2000}),
    ("Corning",           "North America",  "LOCATED_IN", {"facility_type": "headquarters", "is_primary_location": True,  "employee_count_at_site": 15000}),
    ("ASML",              "Western Europe", "LOCATED_IN", {"facility_type": "headquarters", "is_primary_location": True,  "employee_count_at_site": 42000}),
    ("Rare Earth Mining Co","China",        "LOCATED_IN", {"facility_type": "factory",      "is_primary_location": True,  "employee_count_at_site": 15000}),
    ("Livent Corp",       "North America",  "LOCATED_IN", {"facility_type": "headquarters", "is_primary_location": True,  "employee_count_at_site": 2400}),
    ("Apple Inc",         "North America",  "LOCATED_IN", {"facility_type": "headquarters", "is_primary_location": True,  "employee_count_at_site": 160000}),
    ("Tesla Inc",         "North America",  "LOCATED_IN", {"facility_type": "factory",      "is_primary_location": True,  "employee_count_at_site": 40000}),

    # ── AFFECTED_BY: Supplier/Region → RiskEvent ────────────────
    ("TSMC",           "Taiwan Strait Tension 2024",      "AFFECTED_BY", {"impact_level": "direct",   "estimated_recovery_days": 180, "production_impact_percentage": 40.0, "is_currently_active": True}),
    ("Foxconn",        "Taiwan Strait Tension 2024",      "AFFECTED_BY", {"impact_level": "direct",   "estimated_recovery_days": 120, "production_impact_percentage": 30.0, "is_currently_active": True}),
    ("Neon Gas Corp",  "Ukraine Neon Supply Disruption",  "AFFECTED_BY", {"impact_level": "direct",   "estimated_recovery_days": 90,  "production_impact_percentage": 80.0, "is_currently_active": True}),
    ("Sumitomo Chemical","Japan Earthquake Q1 2024",      "AFFECTED_BY", {"impact_level": "direct",   "estimated_recovery_days": 30,  "production_impact_percentage": 15.0, "is_currently_active": False}),
    ("Rare Earth Mining Co","US-China Chip Export Controls","AFFECTED_BY",{"impact_level": "indirect","estimated_recovery_days": 365, "production_impact_percentage": 20.0, "is_currently_active": True}),
    ("ASML",           "ASML Netherlands Export Restrictions","AFFECTED_BY",{"impact_level": "direct","estimated_recovery_days": 730, "production_impact_percentage": 25.0, "is_currently_active": True}),
]


# ──────────────────────────────────────────────
# Database operations
# ──────────────────────────────────────────────

def apply_constraints(session):
    """Apply schema constraints from the .cypher file."""
    constraints_path = Path(__file__).parent.parent / "neo4j" / "constraints.cypher"

    if not constraints_path.exists():
        console.print("[yellow]⚠ constraints.cypher not found, skipping constraints[/yellow]")
        return

    content = constraints_path.read_text()

    # Split on statement boundaries (lines starting with CREATE/DROP/CALL)
    statements = [s.strip() for s in content.split(";") if s.strip() and not s.strip().startswith("//")]

    for stmt in statements:
        if stmt:
            try:
                session.run(stmt)
            except Exception as e:
                # Constraint may already exist — this is fine
                if "already exists" not in str(e).lower():
                    console.print(f"[yellow]⚠ Constraint warning: {e}[/yellow]")

    console.print("[green]✓ Constraints applied[/green]")


def create_nodes(tx, data: dict):
    """Create all node types using MERGE (idempotent)."""
    for supplier in data["suppliers"]:
        tx.run("""
            MERGE (s:Supplier {name: $name})
            SET s += $props
        """, name=supplier["name"], props=supplier)

    for comp in data["components"]:
        tx.run("""
            MERGE (c:Component {name: $name})
            SET c += $props
        """, name=comp["name"], props=comp)

    for mfr in data["manufacturers"]:
        tx.run("""
            MERGE (m:Manufacturer {name: $name})
            SET m += $props
        """, name=mfr["name"], props=mfr)

    for region in data["regions"]:
        tx.run("""
            MERGE (r:GeographicRegion {name: $name})
            SET r += $props
        """, name=region["name"], props=region)

    for event in data["events"]:
        tx.run("""
            MERGE (e:RiskEvent {name: $name})
            SET e += $props
        """, name=event["name"], props=event)


def create_relationships(tx, relationships: list[tuple]):
    """Create all relationships using MERGE (idempotent)."""
    for source, target, rel_type, props in relationships:
        # We use a dynamic relationship type — Cypher doesn't support
        # parameterized relationship types, so we use string formatting here.
        # SAFE: rel_type comes from our own constants list, not user input.
        tx.run(
            f"""
            MATCH (a {{name: $source}})
            MATCH (b {{name: $target}})
            MERGE (a)-[r:{rel_type}]->(b)
            SET r += $props
            SET r.last_updated = datetime()
            """,
            source=source,
            target=target,
            props=props,
        )


def verify_graph(session) -> dict:
    """Verify the seeded graph and return summary statistics."""
    stats = {}

    # Node counts per label
    result = session.run("""
        MATCH (n)
        RETURN labels(n)[0] AS label, count(n) AS count
        ORDER BY count DESC
    """)
    stats["nodes"] = {r["label"]: r["count"] for r in result}

    # Relationship counts per type
    result = session.run("""
        MATCH ()-[r]->()
        RETURN type(r) AS rel_type, count(r) AS count
        ORDER BY count DESC
    """)
    stats["relationships"] = {r["rel_type"]: r["count"] for r in result}

    # Sanity check: sole-source suppliers
    result = session.run("""
        MATCH (s:Supplier)-[r:SUPPLIES_TO]->(m:Manufacturer)
        WHERE r.is_sole_source = true
        RETURN s.name AS supplier, r.component AS component, m.name AS manufacturer
    """)
    stats["sole_source_suppliers"] = [dict(r) for r in result]

    return stats


def print_summary(stats: dict):
    """Print a formatted summary table using Rich."""
    console.print("\n[bold green]✅ Graph seeded successfully![/bold green]\n")

    # Node table
    node_table = Table(title="Nodes Created", style="cyan")
    node_table.add_column("Label", style="bold")
    node_table.add_column("Count", justify="right")
    for label, count in stats["nodes"].items():
        node_table.add_row(label, str(count))
    console.print(node_table)

    # Relationship table
    rel_table = Table(title="Relationships Created", style="magenta")
    rel_table.add_column("Type", style="bold")
    rel_table.add_column("Count", justify="right")
    for rel_type, count in stats["relationships"].items():
        rel_table.add_row(rel_type, str(count))
    console.print(rel_table)

    # Sole-source warning
    if stats["sole_source_suppliers"]:
        console.print("\n[bold red]⚠ Single Points of Failure (sole-source suppliers):[/bold red]")
        for item in stats["sole_source_suppliers"]:
            console.print(f"  • {item['supplier']} → {item['manufacturer']} ({item['component']})")

    console.print(
        "\n[bold]Next steps:[/bold]\n"
        "  1. Open Neo4j Browser: [link=http://localhost:7474]http://localhost:7474[/link]\n"
        "  2. Run: MATCH (n) RETURN n  ← see the full graph\n"
        "  3. Run: MATCH (s:Supplier {{risk_score: 0.91}}) RETURN s  ← find highest risk supplier\n"
    )


# ──────────────────────────────────────────────
# Main
# ──────────────────────────────────────────────

def main():
    console.print(f"[bold]Connecting to Neo4j at [cyan]{NEO4J_URI}[/cyan]...[/bold]")

    try:
        driver = GraphDatabase.driver(
            NEO4J_URI,
            auth=(NEO4J_USER, NEO4J_PASSWORD),
        )
        driver.verify_connectivity()
        console.print("[green]✓ Connected[/green]")
    except ServiceUnavailable:
        console.print(
            f"[red]✗ Cannot connect to Neo4j at {NEO4J_URI}[/red]\n"
            "  Is Docker Compose running? Try: docker compose up -d"
        )
        sys.exit(1)
    except AuthError:
        console.print(
            "[red]✗ Authentication failed[/red]\n"
            "  Check NEO4J_USER and NEO4J_PASSWORD environment variables."
        )
        sys.exit(1)

    seed_data = {
        "suppliers":    SUPPLIERS,
        "components":   COMPONENTS,
        "manufacturers":MANUFACTURERS,
        "regions":      GEOGRAPHIC_REGIONS,
        "events":       RISK_EVENTS,
    }

    with driver.session() as session:
        # Apply constraints first (schema-first approach)
        console.print("\n[bold]Applying schema constraints...[/bold]")
        apply_constraints(session)

        # Create nodes (transactional)
        console.print("[bold]Creating nodes...[/bold]")
        session.execute_write(create_nodes, seed_data)
        console.print("[green]✓ Nodes created[/green]")

        # Create relationships (transactional)
        console.print("[bold]Creating relationships...[/bold]")
        session.execute_write(create_relationships, RELATIONSHIPS)
        console.print("[green]✓ Relationships created[/green]")

        # Verify
        console.print("[bold]Verifying graph...[/bold]")
        stats = verify_graph(session)

    print_summary(stats)
    driver.close()


if __name__ == "__main__":
    main()
