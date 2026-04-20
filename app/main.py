from __future__ import annotations

import json
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .analysis import MultiomicsAnalyzer
from .io import load_modalities
from .persistence import PostgresRepository, new_run_id
from .schemas import AnalysisRequest, AnalysisResponse

app = FastAPI(title="Agentic Multiomics Integrator", version="0.1.0")
STATIC_DIR = Path(__file__).parent / "static"
EXAMPLE_REQUEST_PATH = Path(__file__).parents[1] / "examples" / "request.json"

app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/")
def index() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/health")
def health() -> dict:
    return {
        "name": "Agentic Multiomics Integrator",
        "status": "ok",
        "docs": "/docs",
        "usage": "POST /analyze with JSON request body",
    }


@app.get("/example-request")
def example_request() -> dict:
    if not EXAMPLE_REQUEST_PATH.exists():
        raise HTTPException(status_code=404, detail="Sample request not found.")
    return json.loads(EXAMPLE_REQUEST_PATH.read_text())


@app.post("/analyze", response_model=AnalysisResponse)
def analyze(req: AnalysisRequest) -> AnalysisResponse:
    try:
        run_id = req.run_id or new_run_id()
        modalities = load_modalities([m.model_dump() for m in req.modalities])
        analyzer = MultiomicsAnalyzer(
            sample_id_col=req.sample_id_col,
            batch_col=req.batch_col,
            n_components=req.n_components,
        )
        result, artifacts = analyzer.analyze_with_artifacts(modalities)

        persistence = {
            "enabled": False,
            "persisted": False,
            "store": "postgres+pgvector",
            "message": "DATABASE_URL not configured. Analysis completed without persistence.",
        }

        repo = PostgresRepository.from_env()
        if req.persist and repo is not None:
            try:
                repo.ensure_schema()
                repo.persist_run(
                    run_id=run_id,
                    request_payload=req.model_dump(),
                    result=result,
                    artifacts=artifacts,
                )
                persistence = {
                    "enabled": True,
                    "persisted": True,
                    "store": "postgres+pgvector",
                    "message": "Analysis persisted successfully.",
                }
            except Exception as db_exc:
                persistence = {
                    "enabled": True,
                    "persisted": False,
                    "store": "postgres+pgvector",
                    "message": f"Persistence failed: {db_exc}",
                }
        elif req.persist:
            persistence["enabled"] = False
        else:
            persistence["message"] = "Persistence disabled by request."

        return AnalysisResponse(result=result, run_id=run_id, persistence=persistence)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:  # pragma: no cover
        raise HTTPException(status_code=500, detail=f"Internal error: {exc}") from exc


@app.get("/runs/{run_id}")
def get_run(run_id: str) -> dict:
    repo = PostgresRepository.from_env()
    if repo is None:
        raise HTTPException(status_code=400, detail="DATABASE_URL is not configured.")

    payload = repo.fetch_run(run_id)
    if payload is None:
        raise HTTPException(status_code=404, detail=f"Run '{run_id}' not found.")
    return payload


@app.get("/runs/{run_id}/neighbors")
def get_neighbors(run_id: str, sample_id: str = Query(...), k: int = Query(default=10, ge=1, le=100)) -> dict:
    repo = PostgresRepository.from_env()
    if repo is None:
        raise HTTPException(status_code=400, detail="DATABASE_URL is not configured.")
    nn = repo.nearest_neighbors(run_id=run_id, sample_id=sample_id, k=k)
    if not nn:
        raise HTTPException(
            status_code=404,
            detail=f"No embedding found for sample '{sample_id}' in run '{run_id}'.",
        )
    return {"run_id": run_id, "sample_id": sample_id, "neighbors": nn}
