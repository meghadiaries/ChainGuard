# ingestion package — Phase 2: LLM-based structured extraction pipeline
# Files added in Phase 2:
#   loaders.py           — Document loaders (PDF, HTML, text, CSV)
#   extractor.py         — LLM structured extraction with Pydantic
#   entity_resolution.py — Fuzzy deduplication of entity names
#   graph_writer.py      — Idempotent MERGE upserts with provenance
