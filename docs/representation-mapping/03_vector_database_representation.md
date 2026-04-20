---
layout: default
title: vector database representation
---

# Vector Database Representation Mapping

## Why Vector DB for Multiomics Agents

Vector DB supports semantic retrieval over high-dimensional embeddings:
- nearest-neighbor cohort matching
- retrieval-augmented reasoning for similar biological states
- outlier and novelty detection

This stack uses `pgvector` in PostgreSQL as the default open-source vector layer.

## Recommended Vector Collections

- `sample_embedding_v1`: fused sample/cell embeddings
- `modality_embedding_v1`: modality-specific embeddings
- `feature_embedding_v1`: gene/protein/pathway feature embeddings
- `report_memory_v1`: prior run summaries for agent memory

## Payload Schema

```json
{
  "id": "sample:S0123:run_2026_04_19_001",
  "vector": [0.12, -0.33, 0.77, "..."],
  "metadata": {
    "run_id": "run_2026_04_19_001",
    "sample_id": "S0123",
    "cluster": 2,
    "batch": "B3",
    "modality_confidence": {
      "transcriptomics": 0.89,
      "epigenomics": 0.38,
      "proteomics": 0.53
    },
    "risk_batch": "low"
  }
}
```

## Pattern Mapping

1. Dimensionality reduction:
- store full latent vectors (not only 3D projections)

2. Multi-view alignment:
- store fused vector + unimodal vectors for contrastive retrieval

3. Graph-structured learning:
- store graph-aware embeddings derived from GNN message passing

4. Foundation models:
- store transformer embeddings for cells/features/perturbations

5. Generative synthesis:
- index generated vectors with `is_synthetic=true` and provenance links

## Constraint Handling in Vector DB

- Batch entanglement: filter retrieval by batch or use batch-balanced ANN strategy
- Modality asymmetry: re-rank by confidence-weighted distance
- Causal ambiguity: mark retrieval evidence as correlational by default
- Finite data: enforce uncertainty-aware retrieval thresholds

## Query Patterns

- `Top-k similar samples` for hypothesis transfer
- `Counterfactual neighborhood search` for perturbation candidates
- `Diversity-aware retrieval` to avoid overfitting to dominant cohorts
- `Time-sliced retrieval` for drift-aware comparisons

## Practical Guidance

- Keep embedding versioning explicit (`model_id`, `preprocess_id`)
- Re-index when scaling/normalization changes
- Store lineage references to KV keys and graph node ids

## pgvector Implementation Sketch

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE sample_embedding (
  id text PRIMARY KEY,
  run_id text NOT NULL,
  sample_id text NOT NULL,
  embedding vector(256) NOT NULL,
  metadata jsonb NOT NULL
);

CREATE INDEX sample_embedding_hnsw_idx
ON sample_embedding USING hnsw (embedding vector_cosine_ops);
```

Example query:

```sql
SELECT id, run_id, sample_id, metadata,
       1 - (embedding <=> $1::vector) AS cosine_similarity
FROM sample_embedding
ORDER BY embedding <=> $1::vector
LIMIT 20;
```
