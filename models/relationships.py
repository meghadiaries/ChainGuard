"""
models/relationships.py
=======================
Pydantic v2 models for every EDGE (relationship) type in the supply chain graph.

In Neo4j, relationships are first-class citizens — they carry properties
just like nodes. These models define the schema for those properties.

Relationship types:
  SUPPLIES_TO   : Supplier → Manufacturer  (or Supplier → Supplier for sub-tiers)
  PRODUCES      : Supplier → Component
  DEPENDS_ON    : Component → Component
  LOCATED_IN    : Supplier/Manufacturer → GeographicRegion
  AFFECTED_BY   : Supplier/GeographicRegion → RiskEvent
  EXTRACTED_FROM: Any node → Source (provenance tracking, added in Phase 2)

Interview talking point:
  In a relational DB, relationships are implicit (foreign keys + JOIN).
  In a property graph, relationships are explicit, named, directional, and
  can carry their own properties — this eliminates the need for junction tables
  and makes multi-hop queries dramatically simpler.
"""

from __future__ import annotations

from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field
from models.ontology import FacilityType


# ──────────────────────────────────────────────
# Enumerations
# ──────────────────────────────────────────────

class DependencyType(str, Enum):
    REQUIRES        = "requires"          # hard dependency — cannot substitute
    SUBSTITUTABLE   = "substitutable"     # can use alternative if unavailable
    COMPLEMENTARY   = "complementary"     # used together but neither blocks the other
    OPTIONAL        = "optional"          # used in some configurations only


class ImpactLevel(str, Enum):
    DIRECT   = "direct"    # supplier is in the event's primary impact zone
    INDIRECT = "indirect"  # supplier is affected via a dependent supplier
    POTENTIAL = "potential" # not currently affected but exposure exists


class ContractStatus(str, Enum):
    ACTIVE    = "active"
    EXPIRING  = "expiring"   # < 6 months remaining
    EXPIRED   = "expired"
    RENEGOTIATING = "renegotiating"


# ──────────────────────────────────────────────
# Relationship Models
# ──────────────────────────────────────────────

class SuppliesTo(BaseModel):
    """
    SUPPLIES_TO: Supplier → Manufacturer (or Supplier → Supplier)

    Represents the commercial relationship where a supplier provides
    a specific component to a downstream entity.

    Key property — is_sole_source:
      If True, this supplier is the ONLY source for this component to this buyer.
      This makes the supplier a single point of failure (SPOF).
      In graph terms: in_degree(component from this buyer) == 1

    Interview talking point:
      'volume_percentage' lets us model partial dependencies —
      e.g., TSMC supplies 65% of Apple's A16 chips, SMIC 35%.
      Cascade analysis weights paths by volume_percentage to get
      a more realistic impact estimate than binary on/off.
    """
    component: str = Field(
        ...,
        description="Name of the component being supplied",
    )
    volume_percentage: Optional[float] = Field(
        None,
        ge=0, le=100,
        description="Percentage of total demand this supplier covers (0–100)",
    )
    is_sole_source: bool = Field(
        False,
        description="True if this is the only supplier for this component to this buyer",
    )
    contract_status: ContractStatus = Field(
        ContractStatus.ACTIVE,
        description="Current contract status",
    )
    contract_end_year: Optional[int] = Field(
        None,
        description="Year the current contract expires",
    )
    annual_value_usd: Optional[float] = Field(
        None,
        description="Annual value of this supply relationship in USD",
    )

    model_config = {"json_schema_extra": {"example": {
        "component": "A16 Bionic Chip",
        "volume_percentage": 100.0,
        "is_sole_source": True,
        "contract_status": "active",
    }}}


class Produces(BaseModel):
    """
    PRODUCES: Supplier → Component

    Represents a supplier's manufacturing capability for a specific component.
    Distinct from SUPPLIES_TO: a supplier can PRODUCE something without
    currently SUPPLIES_TO a particular buyer.

    'alternative_sources' count is critical for bottleneck detection:
      alternative_sources == 0 → this supplier is a global monopoly for this component
      alternative_sources == 1 → one alternative exists (still fragile)
      alternative_sources >= 3 → healthy competition, lower cascade risk
    """
    is_primary: bool = Field(
        True,
        description="True if this is the primary/dominant producer globally",
    )
    alternative_sources: int = Field(
        0,
        ge=0,
        description="Number of known alternative suppliers that can produce this component",
    )
    market_share_percentage: Optional[float] = Field(
        None,
        ge=0, le=100,
        description="Estimated global market share for this component",
    )
    technology_node: Optional[str] = Field(
        None,
        description="Manufacturing technology (e.g., '5nm', '7nm' for chips)",
    )

    model_config = {"json_schema_extra": {"example": {
        "is_primary": True,
        "alternative_sources": 0,
        "market_share_percentage": 92.0,
        "technology_node": "3nm",
    }}}


class DependsOn(BaseModel):
    """
    DEPENDS_ON: Component → Component

    Models the bill-of-materials (BOM) graph — which components are
    needed to manufacture another component.

    This relationship is what enables multi-hop cascade analysis:
      A16 Chip -[DEPENDS_ON]-> Photoresist -[DEPENDS_ON]-> Neon Gas
      "If Neon Gas supply stops, Photoresist production stalls,
       which stalls A16 Chip production, which stalls iPhone production."

    Interview talking point:
      Variable-depth traversal in Cypher: MATCH path = (c)-[:DEPENDS_ON*1..5]->(upstream)
      This is O(b^d) where b=avg branching factor, d=depth.
      I bound depth at 5 because real supply chains rarely exceed 5 tiers,
      and unbounded traversal risks exponential blowup.
    """
    dependency_type: DependencyType = Field(
        DependencyType.REQUIRES,
        description="Nature of the dependency between components",
    )
    quantity_per_unit: Optional[int] = Field(
        1,
        ge=1,
        description="How many units of upstream component are needed per unit of downstream",
    )
    is_bottleneck: bool = Field(
        False,
        description="True if this dependency is known to be a supply chain bottleneck",
    )

    model_config = {"json_schema_extra": {"example": {
        "dependency_type": "requires",
        "quantity_per_unit": 1,
        "is_bottleneck": True,
    }}}


class LocatedIn(BaseModel):
    """
    LOCATED_IN: Supplier/Manufacturer → GeographicRegion

    Links an entity to its physical location.
    A supplier can have multiple LOCATED_IN edges (multiple facilities).

    This is key for geographic risk concentration analysis:
      "How many of our critical suppliers are in earthquake-zone regions?"
      → MATCH (s:Supplier)-[:LOCATED_IN]->(g:GeographicRegion)
         WHERE 'earthquake_zone' IN g.risk_factors
         RETURN s.name, s.risk_score
    """
    facility_type: FacilityType = Field(
        FacilityType.FACTORY,
        description="Type of facility at this location",
    )
    is_primary_location: bool = Field(
        True,
        description="True if this is the entity's primary/largest facility",
    )
    employee_count_at_site: Optional[int] = Field(
        None,
        description="Number of employees at this specific facility",
    )

    model_config = {"json_schema_extra": {"example": {
        "facility_type": "factory",
        "is_primary_location": True,
        "employee_count_at_site": 50000,
    }}}


class AffectedBy(BaseModel):
    """
    AFFECTED_BY: Supplier/GeographicRegion → RiskEvent

    Links an entity to a risk event that disrupts it.

    Design decision — impact lives on the edge, not the node:
      The same RiskEvent (e.g., "Taiwan Strait Tension 2024") affects
      different suppliers with different severities and recovery times.
      Storing this on the edge allows per-entity impact modeling.

    Interview talking point:
      This is the graph equivalent of a many-to-many relationship table
      in a relational DB, but with typed, queryable properties.
      In SQL: SELECT * FROM entity_risk_impact WHERE entity_id=? AND event_id=?
      In Cypher: MATCH (s)-[r:AFFECTED_BY]->(e) WHERE s.name=? AND e.name=? RETURN r
    """
    impact_level: ImpactLevel = Field(
        ImpactLevel.DIRECT,
        description="How directly this entity is affected by the event",
    )
    estimated_recovery_days: Optional[int] = Field(
        None,
        ge=0,
        description="Estimated number of days to return to normal operations",
    )
    production_impact_percentage: Optional[float] = Field(
        None,
        ge=0, le=100,
        description="Estimated percentage reduction in production capacity",
    )
    is_currently_active: bool = Field(
        True,
        description="True if this impact is currently ongoing",
    )

    model_config = {"json_schema_extra": {"example": {
        "impact_level": "direct",
        "estimated_recovery_days": 180,
        "production_impact_percentage": 40.0,
        "is_currently_active": True,
    }}}
