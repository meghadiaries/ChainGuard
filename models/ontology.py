"""
models/ontology.py
==================
Pydantic v2 models for every NODE type in the supply chain knowledge graph.

Why Pydantic?
  - Runtime type enforcement on all data entering the graph
  - Auto-generates JSON Schema (used later for LLM structured output)
  - Catches bad data at ingestion time, not query time

Node types in this ontology:
  Supplier → GeographicRegion (LOCATED_IN)
  Supplier → Manufacturer     (SUPPLIES_TO)
  Supplier → Component        (PRODUCES)
  Supplier → RiskEvent        (AFFECTED_BY)
  Component → Component       (DEPENDS_ON)
  Component → Manufacturer    (PRODUCED_BY via Supplier)
"""

from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field, field_validator


# ──────────────────────────────────────────────
# Enumerations
# ──────────────────────────────────────────────

class RiskLevel(str, Enum):
    LOW      = "LOW"
    MEDIUM   = "MEDIUM"
    HIGH     = "HIGH"
    CRITICAL = "CRITICAL"


class EventType(str, Enum):
    NATURAL_DISASTER  = "natural_disaster"
    GEOPOLITICAL      = "geopolitical"
    PANDEMIC          = "pandemic"
    LOGISTICS         = "logistics"
    FINANCIAL         = "financial"
    CYBER             = "cyber"


class FacilityType(str, Enum):
    HEADQUARTERS = "headquarters"
    FACTORY      = "factory"
    WAREHOUSE    = "warehouse"
    R_AND_D      = "r_and_d"
    PORT         = "port"


# ──────────────────────────────────────────────
# Node Models
# ──────────────────────────────────────────────

class Supplier(BaseModel):
    """
    A company that provides raw materials, components, or sub-assemblies.

    'tier' represents position in the supply chain:
      Tier 1 = direct supplier to the manufacturer (e.g., TSMC → Apple)
      Tier 2 = supplier to a Tier 1 (e.g., Neon Gas Corp → TSMC)
      Tier 3+ = deeper upstream (rare earth mines, chemical producers)

    Interview talking point:
      'Tier' is a graph property, but the actual tier depth is dynamic —
      it's computed as the shortest path length from a manufacturer node,
      not stored statically. The stored value is a human-labelled hint.
    """
    name: str = Field(..., description="Canonical supplier name (unique key)")
    country: str = Field(..., description="Country of primary operations")
    tier: int = Field(
        ...,
        ge=1, le=5,
        description="Supply chain tier (1=direct, 5=deepest upstream)",
    )
    risk_score: Optional[float] = Field(
        None,
        ge=0.0, le=1.0,
        description="Composite risk score (0=safe, 1=critical). Set after Phase 3 analysis.",
    )
    capabilities: list[str] = Field(
        default_factory=list,
        description="List of products/processes this supplier can provide",
    )
    annual_revenue_usd: Optional[float] = Field(
        None,
        description="Annual revenue in USD (used for financial risk scoring)",
    )
    employee_count: Optional[int] = Field(
        None,
        description="Headcount (proxy for operational scale)",
    )
    founded_year: Optional[int] = Field(None, description="Year founded")

    @field_validator("name")
    @classmethod
    def name_must_not_be_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Supplier name cannot be empty")
        return v.strip()

    @field_validator("country")
    @classmethod
    def country_must_not_be_empty(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Country cannot be empty")
        return v.strip()

    model_config = {"json_schema_extra": {"example": {
        "name": "TSMC",
        "country": "Taiwan",
        "tier": 1,
        "risk_score": 0.7,
        "capabilities": ["7nm_chips", "5nm_chips", "3nm_chips"],
    }}}


class Component(BaseModel):
    """
    A part, material, chemical, or sub-assembly used in manufacturing.

    'criticality' indicates the business impact if this component is unavailable:
      CRITICAL = no substitute exists; production halts immediately
      HIGH     = substitute exists but takes >60 days to qualify
      MEDIUM   = substitute exists and can be qualified in 30–60 days
      LOW      = easily substituted; commodity item

    Interview talking point:
      'criticality' is semantically different from 'risk_score' on Supplier —
      one measures supply-side risk, the other measures demand-side impact.
      Both are needed for cascade analysis.
    """
    name: str = Field(..., description="Canonical component name (unique key)")
    category: str = Field(
        ...,
        description="Component category: semiconductor | raw_material | chemical | display | energy | mechanical",
    )
    criticality: RiskLevel = Field(
        RiskLevel.MEDIUM,
        description="Business impact if this component is unavailable",
    )
    lead_time_days: Optional[int] = Field(
        None,
        ge=0,
        description="Typical procurement lead time in days",
    )
    unit_cost_usd: Optional[float] = Field(
        None,
        ge=0,
        description="Approximate unit cost in USD",
    )
    has_substitute: bool = Field(
        False,
        description="Whether a qualified substitute exists",
    )
    substitute_names: list[str] = Field(
        default_factory=list,
        description="Names of known substitute components",
    )

    model_config = {"json_schema_extra": {"example": {
        "name": "A16 Bionic Chip",
        "category": "semiconductor",
        "criticality": "CRITICAL",
        "lead_time_days": 90,
        "has_substitute": False,
    }}}


class Manufacturer(BaseModel):
    """
    An entity that assembles components into finished products.
    These are typically the Tier-0 nodes — the end of the supply chain.

    Examples: Apple Inc, Samsung Electronics, Tesla, Boeing
    """
    name: str = Field(..., description="Canonical manufacturer name (unique key)")
    country: str = Field(..., description="Country of primary manufacturing operations")
    capacity_units_per_month: Optional[int] = Field(
        None,
        description="Production capacity in units per month",
    )
    product_lines: list[str] = Field(
        default_factory=list,
        description="Main product families this manufacturer produces",
    )
    annual_revenue_usd: Optional[float] = Field(
        None,
        description="Annual revenue in USD",
    )

    model_config = {"json_schema_extra": {"example": {
        "name": "Apple Inc",
        "country": "USA",
        "capacity_units_per_month": 20_000_000,
        "product_lines": ["iPhone", "MacBook", "iPad"],
    }}}


class GeographicRegion(BaseModel):
    """
    A geographic area relevant to risk assessment.
    Can represent a country, sub-region, or economic zone.

    'risk_factors' is a free-form list of hazard labels.
    These are used in Phase 3 to weight cascade risk scores.

    Interview talking point:
      A supplier LOCATED_IN a high-risk region inherits that region's
      risk_factors — this is a natural JOIN in graph terms, traversed as:
      (Supplier)-[:LOCATED_IN]->(GeographicRegion)-[:HAS_RISK]->()
    """
    name: str = Field(..., description="Region name (unique key)")
    iso_code: Optional[str] = Field(
        None,
        description="ISO 3166-1 alpha-2 country code or custom zone code",
    )
    risk_factors: list[str] = Field(
        default_factory=list,
        description="Active risk labels: earthquake_zone | political_instability | "
                    "conflict_zone | hurricane_coast | flood_plain | trade_sanctions",
    )
    gdp_usd_billions: Optional[float] = Field(
        None,
        description="GDP in USD billions (proxy for regional economic stability)",
    )

    model_config = {"json_schema_extra": {"example": {
        "name": "East Asia",
        "iso_code": "ASIA-E",
        "risk_factors": ["earthquake_zone", "typhoon_corridor"],
    }}}


class RiskEvent(BaseModel):
    """
    A disruption event that can affect one or more suppliers or regions.

    'severity' measures the magnitude of the event itself (not its supply chain impact).
    The supply chain impact is modeled via the AFFECTED_BY relationship's
    'impact_level' and 'estimated_recovery_days' properties.

    Interview talking point:
      Separating 'event severity' (on the node) from 'impact on a specific supplier'
      (on the edge) lets us model the same event having different effects on
      different suppliers — TSMC and Corning are both in the same earthquake zone,
      but TSMC's recovery takes longer because it has no nearby alternative fabs.
    """
    name: str = Field(..., description="Event name (unique key)")
    event_type: EventType = Field(..., description="Category of disruption event")
    severity: RiskLevel = Field(..., description="Magnitude of the event itself")
    date_reported: Optional[datetime] = Field(
        None,
        description="Date the event was first reported (ISO 8601)",
    )
    affected_region: Optional[str] = Field(
        None,
        description="Primary geographic region affected",
    )
    is_ongoing: bool = Field(
        False,
        description="Whether the event is still active",
    )
    estimated_end_date: Optional[datetime] = Field(
        None,
        description="Projected end date (if known)",
    )

    model_config = {"json_schema_extra": {"example": {
        "name": "Taiwan Strait Tension 2024",
        "event_type": "geopolitical",
        "severity": "CRITICAL",
        "affected_region": "East Asia",
        "is_ongoing": True,
    }}}
