---
layout: default
title: pattern crosswalk
---

# Unified Pattern Crosswalk

## Pattern -> Representation Map

| Pattern Class | 3D | Key-Value | Vector DB | Graph |
|---|---|---|---|---|
| Dimensionality Reduction | `coords_3d`, trajectories, region boundaries | method params, run checkpoints | full latent vectors, ANN retrieval | cluster membership edges, region nodes |
| Multi-View Alignment | fused point with modality channels | modality weights and confidence snapshots | fused + unimodal embeddings | `Sample-HAS_MODALITY` weighted edges |
| Graph-Structured Learning | neighborhood overlays | graph version ids | graph-aware embeddings | native node/edge reasoning |
| Foundation Models | projected embedding drift dashboards | model/prompt/version metadata | transformer embedding index | attention-derived candidate relations |
| Generative Synthesis | synthetic-vs-real overlays | seed/config/provenance keys | synthetic embedding partition | `SYNTHESIZED_FROM` lineage edges |

## Constraint -> Representation Controls

| Constraint | 3D Control | KV Control | Vector Control | Graph Control |
|---|---|---|---|---|
| Batch Effect Entanglement | color by batch, separation inspection | persist batch risk per run | batch-filter/re-rank retrieval | `Run LIMITED_BY BatchEffect` edges |
| Modality Asymmetry | confidence as opacity/size | modality confidence keys | confidence-weighted distance/re-rank | weighted modality edges |
| Causal Ambiguity | observational vs perturbational visual channels | claim-type tags | retrieve causal evidence separately | `ASSOCIATED_WITH` vs causal edge types |
| Finite Data Regime | density and sparse-region cues | threshold/gating metadata | uncertainty-aware top-k thresholds | support-count and confidence attributes |

## End-to-End Reference Architecture

1. Ingest run config and source metadata into KV.
2. Build/refresh embeddings and push vectors to Vector DB.
3. Project embeddings into 3D for operator-facing review.
4. Materialize biological and provenance relations in Graph.
5. Let the agent reason across all stores:
- deterministic control from KV
- semantic retrieval from Vector DB
- mechanistic reasoning and explainability from Graph
- human validation in 3D

## Recommended Minimum Viable Stack

- KV: Postgres JSONB table (optional Valkey cache for transient state)
- Vector: pgvector in Postgres (`hnsw` or `ivfflat` indexes)
- Graph: Apache AGE on Postgres (or Neo4j Community as alternate)
- 3D: Plotly/Deck.gl/Three.js or ParaView-style scientific views

## Governance Checklist

- Every output links to: `run_id`, `input_hash`, `model_version`, `embedding_version`
- Every hypothesis has a `constraint_profile`
- Every synthetic artifact has lineage to original evidence
- Every retrieval path is reproducible via stored query params
