"""
ingestion/extract.py
====================
Simple LLM-based extraction pipeline for supply chain entities and relationships.
This is a placeholder/mock implementation for Phase 2 development.
In production, replace the mock_extract_with_llm function with a real LLM call
(e.g., using Claude API, LangChain, or LlamaIndex) that returns structured JSON
conforming to the Pydantic models in models/ontology.py and models/relationships.py.
"""

import sys
import os
from typing import List, Dict, Any
from pydantic import ValidationError

# Add the parent directory to sys.path to allow importing from models
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from models.ontology import (
    Supplier,
    Component,
    Manufacturer,
    GeographicRegion,
    RiskEvent,
    RiskLevel,
    EventType,
    FacilityType,
)
from models.relationships import (
    SuppliesTo,
    Produces,
    DependsOn,
    LocatedIn,
    AffectedBy,
    DependencyType,
    ImpactLevel,
    ContractStatus,
)


def mock_extract_with_llm(text: str) -> Dict[str, Any]:
    """
    Mock LLM extraction function.
    Replace this with actual LLM call (e.g., using claude-3-5-sonnet) that
    returns JSON with keys: 'nodes' and 'relationships'.
    For demonstration, we return a hardcoded example based on a sample text.
    """
    # In a real implementation, you would prompt the LLM with the text and
    # a schema derived from the Pydantic models, then parse the JSON output.
    # Here we return a static example for illustration.
    return {
        "nodes": [
            {
                "type": "Supplier",
                "data": {
                    "name": "TSMC",
                    "country": "Taiwan",
                    "tier": 1,
                    "risk_score": 0.7,
                    "capabilities": ["7nm_chips", "5nm_chips", "3nm_chips"],
                    "annual_revenue_usd": 75000000000,
                    "employee_count": 65000,
                    "founded_year": 1987,
                }
            },
            {
                "type": "Component",
                "data": {
                    "name": "A16 Bionic Chip",
                    "category": "semiconductor",
                    "criticality": "CRITICAL",
                    "lead_time_days": 90,
                    "unit_cost_usd": 120.0,
                    "has_substitute": False,
                    "substitute_names": [],
                }
            },
            {
                "type": "Manufacturer",
                "data": {
                    "name": "Apple Inc",
                    "country": "USA",
                    "capacity_units_per_month": 20000000,
                    "product_lines": ["iPhone", "MacBook", "iPad"],
                    "annual_revenue_usd": 383000000000,
                }
            },
            {
                "type": "GeographicRegion",
                "data": {
                    "name": "East Asia",
                    "iso_code": "ASIA-E",
                    "risk_factors": ["earthquake_zone", "typhoon_corridor"],
                    "gdp_usd_billions": 25000,
                }
            },
            {
                "type": "RiskEvent",
                "data": {
                    "name": "Taiwan Strait Tension 2024",
                    "event_type": "geopolitical",
                    "severity": "CRITICAL",
                    "date_reported": "2024-01-15T00:00:00Z",
                    "affected_region": "East Asia",
                    "is_ongoing": True,
                }
            },
        ],
        "relationships": [
            {
                "type": "PRODUCES",
                "start": "TSMC",
                "end": "A16 Bionic Chip",
                "data": {
                    "is_primary": True,
                    "alternative_sources": 0,
                    "market_share_percentage": 92.0,
                    "technology_node": "3nm",
                }
            },
            {
                "type": "SUPPLIES_TO",
                "start": "TSMC",
                "end": "Apple Inc",
                "data": {
                    "component": "A16 Bionic Chip",
                    "volume_percentage": 100.0,
                    "is_sole_source": True,
                    "contract_status": "active",
                    "contract_end_year": 2026,
                    "annual_value_usd": 15000000000,
                }
            },
            {
                "type": "LOCATED_IN",
                "start": "TSMC",
                "end": "East Asia",
                "data": {
                    "facility_type": "factory",
                    "is_primary_location": True,
                    "employee_count_at_site": 50000,
                }
            },
            {
                "type": "AFFECTED_BY",
                "start": "TSMC",
                "end": "Taiwan Strait Tension 2024",
                "data": {
                    "impact_level": "direct",
                    "estimated_recovery_days": 180,
                    "production_impact_percentage": 40.0,
                    "is_currently_active": True,
                }
            },
        ]
    }


def validate_and_convert(nodes_raw: List[Dict], rels_raw: List[Dict]) -> tuple[list, list]:
    """
    Validate raw node/relationship dictionaries against Pydantic models
    and return lists of model instances.
    """
    node_instances = []
    rel_instances = []

    # Map node type to model class
    node_type_map = {
        "Supplier": Supplier,
        "Component": Component,
        "Manufacturer": Manufacturer,
        "GeographicRegion": GeographicRegion,
        "RiskEvent": RiskEvent,
    }

    # Map relationship type to model class
    rel_type_map = {
        "SUPPLIES_TO": SuppliesTo,
        "PRODUCES": Produces,
        "DEPENDS_ON": DependsOn,
        "LOCATED_IN": LocatedIn,
        "AFFECTED_BY": AffectedBy,
    }

    for node in nodes_raw:
        node_type = node.get("type")
        data = node.get("data", {})
        model_cls = node_type_map.get(node_type)
        if model_cls is None:
            raise ValueError(f"Unknown node type: {node_type}")
        try:
            instance = model_cls(**data)
            node_instances.append((node_type, instance))
        except ValidationError as e:
            raise ValueError(f"Validation error for {node_type}: {e}")

    for rel in rels_raw:
        rel_type = rel.get("type")
        start = rel.get("start")
        end = rel.get("end")
        data = rel.get("data", {})
        model_cls = rel_type_map.get(rel_type)
        if model_cls is None:
            raise ValueError(f"Unknown relationship type: {rel_type}")
        try:
            # The relationship models don't need start/end names; those are used
            # later when creating nodes/relationships in Neo4j.
            instance = model_cls(**data)
            rel_instances.append((rel_type, start, end, instance))
        except ValidationError as e:
            raise ValueError(f"Validation error for {rel_type}: {e}")

    return node_instances, rel_instances


def extract_and_validate(text: str) -> tuple[list, list]:
    """
    Main entry point: run extraction (mock LLM) and validate results.
    Returns:
        nodes: list of (type_label, model_instance)
        relationships: list of (rel_type, start_name, end_name, model_instance)
    """
    raw = mock_extract_with_llm(text)
    nodes_raw = raw.get("nodes", [])
    rels_raw = raw.get("relationships", [])
    return validate_and_convert(nodes_raw, rels_raw)


if __name__ == "__main__":
    # Example usage
    sample_text = """
    TSMC, located in Taiwan, is a tier-1 supplier that produces the A16 Bionic Chip.
    Apple Inc, based in the USA, sources this chip exclusively from TSMC.
    The ongoing Taiwan Strait Tension 2024 geopolitical event poses a direct risk to TSMC's operations.
    """
    try:
        nodes, rels = extract_and_validate(sample_text)
        print("Extracted nodes:")
        for ntype, inst in nodes:
            print(f"  {ntype}: {inst}")
        print("\nExtracted relationships:")
        for rtype, start, end, inst in rels:
            print(f"  ({start}) -[{rtype}]-> ({end}): {inst}")
    except Exception as e:
        print(f"Extraction failed: {e}")