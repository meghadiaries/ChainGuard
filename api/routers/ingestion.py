"""
API routes for the LLM ingestion pipeline.
"""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Dict, Any
import sys
import os

# Add the parent directory to sys.path to allow importing from ingestion
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from ingestion.extract import extract_and_validate

router = APIRouter(prefix="/ingest", tags=["ingestion"])

class TextInput(BaseModel):
    text: str

class NodeOutput(BaseModel):
    type: str
    data: Dict[str, Any]

class RelationshipOutput(BaseModel):
    type: str
    start: str
    end: str
    data: Dict[str, Any]

class IngestionResponse(BaseModel):
    nodes: List[NodeOutput]
    relationships: List[RelationshipOutput]

@router.post("/", response_model=IngestionResponse)
async def ingest_text(payload: TextInput):
    """
    Extract supply chain entities and relationships from the provided text.
    Returns validated nodes and relationships conforming to the ontology.
    """
    try:
        nodes, relationships = extract_and_validate(payload.text)
        # Convert to output format
        node_out = []
        for node_type, instance in nodes:
            node_out.append(NodeOutput(type=node_type, data=instance.model_dump()))

        rel_out = []
        for rel_type, start, end, instance in relationships:
            rel_out.append(RelationshipOutput(
                type=rel_type,
                start=start,
                end=end,
                data=instance.model_dump()
            ))

        return IngestionResponse(nodes=node_out, relationships=rel_out)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))