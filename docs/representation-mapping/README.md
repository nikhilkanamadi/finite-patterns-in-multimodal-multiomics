---
layout: default
title: README
---

# Agentic Pattern Mapping: 3D, Key-Value, Vector DB, and Graphs

This guide maps the multiomics agentic analysis patterns into four complementary data representations:
- `3D` for spatial/trajectory/state manifolds
- `Key-Value` for deterministic state, configs, and orchestration checkpoints
- `Vector Database` for similarity search, retrieval, and semantic memory
- `Graph` for biological priors, lineage relations, and explainable reasoning paths

## Scope

The mapping is grounded in the five pattern classes used by this application:
1. Dimensionality reduction and manifold learning
2. Multi-view latent alignment
3. Graph-structured learning
4. Transformer/foundation-model representations
5. Generative cross-modal synthesis

And respects the four structural constraints:
- Batch effect entanglement
- Modality asymmetry
- Causal ambiguity
- Finite data regimes

## Files

- `01_3d_representation.md`: spatial manifold and trajectory modeling
- `02_key_value_representation.md`: orchestrator memory, config, and run-state modeling
- `03_vector_database_representation.md`: embedding-first retrieval architecture
- `04_graph_representation.md`: typed knowledge graph for biology and agent traces
- `05_pattern_crosswalk.md`: one-table mapping from pattern classes to all representations

## Design Principle

Use all four representations together, not as alternatives:
- KV is source-of-truth for deterministic state
- Vector DB handles fuzzy retrieval over high-dimensional evidence
- Graph carries explicit relations and mechanistic priors
- 3D externalizes latent geometry for human interpretation and control loops

## Open-Source Reference Stack (Postgres-First)

- `PostgreSQL` as primary system of record
- `pgvector` inside Postgres for embedding similarity search
- `Apache AGE` (Postgres extension) for graph/Cypher workflows, or `Neo4j Community` if separate graph DB is preferred
- `Valkey` (or Redis OSS-compatible deployment) for transient queue/cache state
- `MinIO` for model artifacts, reports, and lineage payload blobs
- `FastAPI + Plotly/Three.js` for API + 3D exploration
