"""
ingestion/extract.py
====================
LLM-based extraction pipeline for supply chain entities and relationships.
Supports multiple LLM providers (Claude, OpenAI, Groq) with fallback mechanism.
"""

import json
import os
import sys
from typing import List, Dict, Any, Optional
from pydantic import ValidationError
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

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


def extract_with_claude(text: str) -> Dict[str, Any]:
    """
    Extract supply chain entities and relationships using Claude (Anthropic) API.
    Returns structured JSON with 'nodes' and 'relationships' keys.
    """
    try:
        import anthropic

        api_key = os.getenv("ANTHROPIC_API_KEY")
        if not api_key:
            raise ValueError("ANTHROPIC_API_KEY not found in environment variables")

        client = anthropic.Anthropic(api_key=api_key)

        # Define the schema for structured output based on our Pydantic models
        system_prompt = """You are an expert in supply chain management and knowledge graph construction.
        Extract entities and relationships from the provided text according to the following ontology:

        Node Types:
        - Supplier: name (str), country (str), tier (int 1-5), risk_score (float 0-1 optional), capabilities (list[str]), annual_revenue_usd (float optional), employee_count (int optional), founded_year (int optional)
        - Component: name (str), category (str), criticality (enum: LOW, MEDIUM, HIGH, CRITICAL), lead_time_days (int optional), unit_cost_usd (float optional), has_substitute (bool), substitute_names (list[str])
        - Manufacturer: name (str), country (str), capacity_units_per_month (int optional), product_lines (list[str]), annual_revenue_usd (float optional)
        - GeographicRegion: name (str), iso_code (str optional), risk_factors (list[str]), gdp_usd_billions (float optional)
        - RiskEvent: name (str), event_type (enum: NATURAL_DISASTER, GEOPOLITICAL, PANDEMIC, LOGISTICS, FINANCIAL, CYBER), severity (enum: LOW, MEDIUM, HIGH, CRITICAL), date_reported (ISO string optional), affected_region (str optional), is_ongoing (bool), estimated_end_date (ISO string optional)

        Relationship Types:
        - PRODUCES: Supplier -> Component: is_primary (bool), alternative_sources (int), market_share_percentage (float optional), technology_node (str optional)
        - SUPPLIES_TO: Supplier -> Manufacturer/Supplier: component (str), volume_percentage (float 0-100 optional), is_sole_source_contract_status (enum: ACTIVE, EXPIRING, EXPIRED, RENEGOTIATING), contract_end_year (int optional), annual_value_usd (float optional)
        - DEPENDS_ON: Component -> Component: dependency_type (enum: REQUIRES, SUBSTITUTABLE, COMPLEMENTARY, OPTIONAL), quantity_per_unit (int >=1 optional), is_bottleneck (bool)
        - LOCATED_IN: Supplier/Manufacturer -> GeographicRegion: facility_type (enum: HEADQUARTERS, FACTORY, WAREHOUSE, R_AND_D, PORT), is_primary_location (bool), employee_count_at_site (int optional)
        - AFFECTED_BY: Supplier/GeographicRegion -> RiskEvent: impact_level (enum: DIRECT, INDIRECT, POTENTIAL), estimated_recovery_days (int >=0 optional), production_impact_percentage (float 0-100 optional), is_currently_active (bool)

        Return ONLY a JSON object with exactly two keys:
        1. "nodes": array of node objects, each with "type" (string matching node type) and "data" (object with node properties)
        2. "relationships": array of relationship objects, each with "type" (string matching relationship type), "start" (source node name), "end" (target node name), and "data" (object with relationship properties)

        Ensure all required fields are present and use appropriate data types. Do not include any explanatory text."""

        user_prompt = f"""Extract supply chain entities and relationships from this text:

        {text}

        Return the result as valid JSON matching the schema described."""

        response = client.messages.create(
            model="claude-3-5-sonnet-20241022",
            max_tokens=4000,
            temperature=0.1,
            system=system_prompt,
            messages=[
                {"role": "user", "content": user_prompt}
            ]
        )

        # Extract the JSON from the response
        response_text = response.content[0].text

        # Try to parse as JSON - handle potential markdown formatting
        try:
            # Look for JSON block in the response
            if "```json" in response_text:
                json_str = response_text.split("```json")[1].split("```")[0].strip()
            elif "```" in response_text:
                # Handle generic code blocks
                parts = response_text.split("```")
                if len(parts) >= 3:
                    json_str = parts[1].strip()
                else:
                    json_str = response_text.strip()
            else:
                json_str = response_text.strip()

            result = json.loads(json_str)

            # Validate that we have the expected structure
            if "nodes" not in result or "relationships" not in result:
                raise ValueError("Response missing required 'nodes' or 'relationships' keys")

            return result

        except json.JSONDecodeError as e:
            raise ValueError(f"Failed to parse LLM response as JSON: {e}. Response: {response_text}")

    except ImportError:
        raise ImportError("Anthropic library not installed. Install with: pip install anthropic")
    except Exception as e:
        raise RuntimeError(f"Claude API extraction failed: {e}")


def extract_with_openai(text: str) -> Dict[str, Any]:
    """
    Extract supply chain entities and relationships using OpenAI API as fallback.
    """
    try:
        import openai

        api_key = os.getenv("OPENAI_API_KEY")
        if not api_key:
            raise ValueError("OPENAI_API_KEY not found in environment variables")

        client = openai.OpenAI(api_key=api_key)

        # Similar prompt as Claude but adapted for OpenAI
        system_prompt = """You are an expert in supply chain management and knowledge graph construction.
        Extract entities and relationships from the provided text according to the supplied ontology.
        Return ONLY valid JSON with 'nodes' and 'relationships' arrays as specified in the ontology description."""

        user_prompt = f"""Extract supply chain entities and relationships from this text:

        {text}

        Ontology:
        Node Types: Supplier, Component, Manufacturer, GeographicRegion, RiskEvent
        Relationship Types: PRODUCES, SUPPLIES_TO, DEPENDS_ON, LOCATED_IN, AFFECTED_BY

        Return JSON with this exact structure:
        {{
            "nodes": [{{"type": "NodeType", "data": {{}}}}],
            "relationships": [{{"type": "RelationshipType", "start": "source_name", "end": "target_name", "data": {{}}}}]
        }}"""

        response = client.chat.completions.create(
            model="gpt-4o",
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt}
            ],
            temperature=0.1,
            max_tokens=4000
        )

        response_text = response.choices[0].message.content

        # Parse JSON response
        try:
            if "```json" in response_text:
                json_str = response_text.split("```json")[1].split("```")[0].strip()
            elif "```" in response_text:
                # Handle generic code blocks
                parts = response_text.split("```")
                if len(parts) >= 3:
                    json_str = parts[1].strip()
                else:
                    json_str = response_text.strip()
            else:
                json_str = response_text.strip()

            result = json.loads(json_str)

            if "nodes" not in result or "relationships" not in result:
                raise ValueError("Response missing required 'nodes' or 'relationships' keys")

            return result

        except json.JSONDecodeError as e:
            raise ValueError(f"Failed to parse OpenAI response as JSON: {e}. Response: {response_text}")

    except ImportError:
        raise ImportError("OpenAI library not installed. Install with: pip install openai")
    except Exception as e:
        raise RuntimeError(f"OpenAI API extraction failed: {e}")


def extract_with_groq(text: str) -> Dict[str, Any]:
    """
    Extract supply chain entities and relationships using Groq API as fallback.
    """
    try:
        from groq import Groq

        api_key = os.getenv("GROQ_API_KEY")
        if not api_key:
            raise ValueError("GROQ_API_KEY not found in environment variables")

        client = Groq(api_key=api_key)

        system_prompt = """You are an expert in supply chain management and knowledge graph construction.
        Extract entities and relationships from the provided text according to the supplied ontology.
        Return ONLY valid JSON with 'nodes' and 'relationships' arrays."""

        user_prompt = f"""Extract supply chain entities and relationships from this text:

        {text}

        Return JSON with nodes and arrays as described in the system prompt."""

        response = client.chat.completions.create(
            model="llama3-70b-8192",
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt}
            ],
            temperature=0.1,
            max_tokens=4000
        )

        response_text = response.choices[0].message.content

        # Parse JSON response
        try:
            if "```json" in response_text:
                json_str = response_text.split("```json")[1].split("```")[0].strip()
            elif "```" in response_text:
                # Handle generic code blocks
                parts = response_text.split("```")
                if len(parts) >= 3:
                    json_str = parts[1].strip()
                else:
                    json_str = response_text.strip()
            else:
                json_str = response_text.strip()

            result = json.loads(json_str)

            if "nodes" not in result or "relationships" not in result:
                raise ValueError("Response missing required 'nodes' or 'relationships' keys")

            return result

        except json.JSONDecodeError as e:
            raise ValueError(f"Failed to parse Groq response as JSON: {e}. Response: {response_text}")

    except ImportError:
        raise ImportError("Groq library not installed. Install with: pip install groq")
    except Exception as e:
        raise RuntimeError(f"Groq API extraction failed: {e}")


def extract_with_llm(text: str, provider: str = "claude") -> Dict[str, Any]:
    """
    Extract supply chain entities and relationships using the specified LLM provider.
    Falls back to other providers if the primary fails.

    Args:
        text: Input text to extract from
        provider: Primary provider to use ("claude", "openai", "groq")

    Returns:
        Dictionary with 'nodes' and 'relationships' keys
    """
    # Try the primary provider first
    try:
        if provider.lower() == "claude":
            return extract_with_claude(text)
        elif provider.lower() == "openai":
            return extract_with_openai(text)
        elif provider.lower() == "groq":
            return extract_with_groq(text)
        else:
            raise ValueError(f"Unsupported provider: {provider}")
    except Exception as e:
        # Log the error and try fallbacks
        print(f"Primary provider {provider} failed: {e}")

        # Try fallback providers in order
        fallback_order = ["claude", "openai", "groq"]
        if provider.lower() in fallback_order:
            fallback_order.remove(provider.lower())  # Remove the failed primary

        for fallback in fallback_order:
            try:
                print(f"Trying fallback provider: {fallback}")
                if fallback == "claude":
                    return extract_with_claude(text)
                elif fallback == "openai":
                    return extract_with_openai(text)
                elif fallback == "groq":
                    return extract_with_groq(text)
            except Exception as fallback_error:
                print(f"Fallback provider {fallback} also failed: {fallback_error}")
                continue

        # If all providers fail, raise the last error
        raise RuntimeError(f"All LLM providers failed. Last error: {e}")


def mock_extract_with_llm(text: str) -> Dict[str, Any]:
    """
    Mock LLM extraction function for testing and development.
    Returns a hardcoded example based on sample text.
    Kept for backward compatibility and testing.
    """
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


def extract_and_validate(text: str, use_mock: bool = False) -> tuple[list, list]:
    """
    Main entry point: run extraction (LLM or mock) and validate results.

    Args:
        text: Input text to extract from
        use_mock: If True, use mock extraction; if False, use real LLM

    Returns:
        nodes: list of (type_label, model_instance)
        relationships: list of (rel_type, start_name, end_name, model_instance)
    """
    if use_mock:
        raw = mock_extract_with_llm(text)
    else:
        raw = extract_with_llm(text)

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
        nodes, rels = extract_and_validate(sample_text, use_mock=True)  # Use mock for demo
        print("Extracted nodes:")
        for ntype, inst in nodes:
            print(f"  {ntype}: {inst}")
        print("\nExtracted relationships:")
        for rtype, start, end, inst in rels:
            print(f"  ({start}) -[{rtype}]-> ({end}): {inst}")
    except Exception as e:
        print(f"Extraction failed: {e}")