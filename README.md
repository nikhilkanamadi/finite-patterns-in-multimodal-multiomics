# Agentic Multiomics Integrator

A fully runnable application that uses an agent-style orchestration pipeline to integrate multimodal multiomics data and surface results aligned to known constraints:
- Batch effect entanglement
- Modality asymmetry
- Causal ambiguity
- Finite-data/sparsity regime

## What It Does

- Loads multiple omics CSVs (supports mosaic missing modalities by sample)
- Profiles each modality (sparsity, missingness, variance, confidence)
- Builds confidence-weighted joint embedding (PCA)
- Performs unsupervised clustering and reports silhouette
- Scores batch-effect risk when batch metadata exists
- Produces feature-level interpretability signals
- Produces confounder-adjusted cross-modality causal candidates with intervention hints (`causal_engine`)
- Emits recommendations tied to constraint risk
- Optionally persists runs to `PostgreSQL + pgvector` (KV + vectors + graph-shaped lineage tables)

## Project Layout

- `app/main.py`: FastAPI service (`/analyze`)
- `app/analysis.py`: Agentic orchestration + analysis tools
- `app/persistence.py`: Postgres/pgvector persistence + retrieval
- `app/io.py`: CSV loading
- `app/cli.py`: CLI runner
- `app/static/index.html`: advanced frontend UI
- `app/static/styles.css`: visual system, responsive layout, motion
- `app/static/app.js`: 3D UI + live console (demo mode or live `/analyze` via API base URL)
- `scripts/generate_sample_data.py`: synthetic data generator
- `examples/request.json`: ready analysis request
- `tests/test_smoke.py`: smoke test

## Quickstart

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python scripts/generate_sample_data.py
python -m app.cli examples/request.json -o analysis_result.json
cat analysis_result.json
```

## Run API

```bash
uvicorn app.main:app --reload --port 8000
```

Open frontend at `http://127.0.0.1:8000/`.

## GitHub Pages (Static Frontend)

- GitHub Pages deploys directly from `app/static` using `.github/workflows/pages.yml`.
- In repository settings, set **Pages -> Source** to **GitHub Actions**.
- On `github.io`, the app runs fully as static frontend + 3D UI.
- Live API calls are optional: set **API Base URL** in the console panel to use your deployed backend.

### Optional persistence

Set `DATABASE_URL` to persist each run:

```bash
export DATABASE_URL='postgresql://postgres:postgres@localhost:5432/postgres'
```

When configured, `POST /analyze` will:
- create schema (`run_kv`, `sample_embedding`, `graph_node`, `graph_edge`)
- store run config/result
- store sample embeddings in `pgvector`
- store graph-shaped lineage records

Additional endpoints:
- `GET /runs/{run_id}`: retrieve persisted run payload
- `GET /runs/{run_id}/neighbors?sample_id=S0001&k=10`: nearest neighbors in embedding space

### `POST /analyze` request shape

```json
{
  "sample_id_col": "sample_id",
  "batch_col": "batch",
  "n_components": 10,
  "run_id": null,
  "persist": true,
  "modalities": [
    {"name": "meta", "path": "data/meta.csv"},
    {"name": "transcriptomics", "path": "data/transcriptomics.csv"},
    {"name": "epigenomics", "path": "data/epigenomics.csv"},
    {"name": "proteomics", "path": "data/proteomics.csv"}
  ]
}
```

## Notes

- This is a production-style MVP: fully functional for ingestion, integration, and reporting.
- Causal claims are intentionally not inferred from observational data.
- For real deployment, add authentication, persistent storage, job queueing, and richer model components (e.g., VAE/GNN/transformers).
