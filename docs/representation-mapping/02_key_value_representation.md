---
layout: default
title: key value representation
---

# Key-Value Representation Mapping

## Why Key-Value in Agentic Systems

KV storage is ideal for deterministic orchestration state:
- run configs
- step outputs
- checkpoints
- status and retry metadata

KV gives low-latency reads/writes and predictable behavior for workflow engines.

For this stack, use `PostgreSQL JSONB` as durable KV and `Valkey` as optional transient cache/queue.

## Core Key Spaces

- `run:{run_id}:config`
- `run:{run_id}:status`
- `run:{run_id}:step:{step_name}`
- `sample:{sample_id}:modality:{name}:quality`
- `cluster:{run_id}:{cluster_id}:summary`
- `constraint:{run_id}:{constraint_name}`

## Example Values

```json
{
  "run_id": "run_2026_04_19_001",
  "sample_id_col": "sample_id",
  "batch_col": "batch",
  "n_components": 10,
  "modalities": ["meta", "transcriptomics", "epigenomics", "proteomics"],
  "created_at": "2026-04-19T16:05:00Z"
}
```

```json
{
  "step": "weighted_embedding",
  "status": "completed",
  "duration_ms": 842,
  "output_ref": "vec:run_2026_04_19_001:embedding:v1"
}
```

## Pattern Mapping

1. Dimensionality reduction:
- store params (`method`, `n_components`) and hash of input feature set

2. Multi-view alignment:
- store modality weights/confidence snapshots

3. Graph learning:
- store graph version ids and provenance

4. Foundation model usage:
- store model name, checkpoint id, prompt/task config

5. Generative synthesis:
- store generation seed, constraints, and audit tags

## Constraint Handling in KV

- Batch entanglement: persist batch risk score for each run
- Modality asymmetry: persist confidence per modality and version
- Causal ambiguity: persist claim type tags (`associational`, `causal_candidate`)
- Finite data: persist sample-size/sparsity thresholds used by gating rules

## Best Practices

- Make keys immutable by run version to preserve reproducibility
- Add TTL only for transient logs, not scientific audit records
- Attach every derived artifact to a run id and input hash

## Postgres JSONB Layout (Recommended)

```sql
CREATE TABLE run_kv (
  run_id text NOT NULL,
  key text NOT NULL,
  value jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (run_id, key)
);

CREATE INDEX run_kv_value_gin_idx ON run_kv USING gin (value);
```

Suggested key examples:
- `config`
- `status`
- `step:weighted_embedding`
- `constraint:batch_effect`
