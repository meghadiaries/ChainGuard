// ============================================================
// Neo4j Constraints & Indexes for Supply Chain Knowledge Graph
// Run this ONCE after the container starts (via seed script)
// ============================================================

// --- Uniqueness Constraints ---
// These also automatically create B-tree indexes on the constrained property

CREATE CONSTRAINT supplier_name IF NOT EXISTS
  FOR (s:Supplier) REQUIRE s.name IS UNIQUE;

CREATE CONSTRAINT component_name IF NOT EXISTS
  FOR (c:Component) REQUIRE c.name IS UNIQUE;

CREATE CONSTRAINT manufacturer_name IF NOT EXISTS
  FOR (m:Manufacturer) REQUIRE m.name IS UNIQUE;

CREATE CONSTRAINT region_name IF NOT EXISTS
  FOR (r:GeographicRegion) REQUIRE r.name IS UNIQUE;

CREATE CONSTRAINT risk_event_name IF NOT EXISTS
  FOR (e:RiskEvent) REQUIRE e.name IS UNIQUE;

CREATE CONSTRAINT source_uri IF NOT EXISTS
  FOR (s:Source) REQUIRE s.uri IS UNIQUE;

// --- Composite Index: fast risk score queries ---
CREATE INDEX supplier_risk IF NOT EXISTS
  FOR (s:Supplier) ON (s.country, s.risk_score);

// --- Index: component criticality ---
CREATE INDEX component_criticality IF NOT EXISTS
  FOR (c:Component) ON (c.criticality);

// --- Full-Text Index: for natural-language entity search ---
CREATE FULLTEXT INDEX entity_search IF NOT EXISTS
  FOR (n:Supplier|Component|Manufacturer)
  ON EACH [n.name, n.category];
