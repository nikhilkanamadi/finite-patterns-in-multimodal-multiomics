from __future__ import annotations

from pydantic import BaseModel, Field


class ModalityInput(BaseModel):
    name: str = Field(..., description="Short modality name, e.g. transcriptomics")
    path: str = Field(..., description="Absolute or relative CSV file path")


class AnalysisRequest(BaseModel):
    sample_id_col: str = Field(default="sample_id")
    batch_col: str | None = Field(default=None)
    n_components: int = Field(default=10, ge=2, le=100)
    run_id: str | None = Field(default=None, description="Optional run id. Auto-generated if omitted.")
    persist: bool = Field(default=True, description="Persist results into Postgres/pgvector when DATABASE_URL is configured.")
    modalities: list[ModalityInput]


class AnalysisResponse(BaseModel):
    result: dict
    run_id: str
    persistence: dict
