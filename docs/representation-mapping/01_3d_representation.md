---
layout: default
title: 3d representation
---

# 3D Representation Mapping

## Why 3D for Agentic Multiomics

3D is the most interpretable projection layer for high-dimensional agentic state:
- `x, y, z` represent latent biological state
- color/size/shape encode uncertainty, modality confidence, and cluster identity
- time creates a 4th axis for trajectory animation (differentiation, disease progression, response)

## Canonical 3D Entities

- `SamplePoint`: one sample/cell/patient in latent 3D
- `TrajectoryEdge`: temporal or pseudotime links between points
- `Region`: convex hulls for discovered clusters or phenotypic states
- `Anchor`: known biology landmarks (cell type markers, pathway activation landmarks)

## Minimal Schema (JSON)

```json
{
  "sample_id": "S0123",
  "coords_3d": [0.41, -1.22, 2.03],
  "cluster": 2,
  "batch": "B3",
  "modality_confidence": {
    "transcriptomics": 0.89,
    "epigenomics": 0.38,
    "proteomics": 0.53
  },
  "uncertainty": 0.17,
  "timestamp": "2026-04-19T16:00:00Z"
}
```

## Pattern Mapping

1. Dimensionality reduction/manifold learning:
- direct mapping to `coords_3d`
- retain original `nD` vectors in vector DB and store 3D only for visualization/control

2. Multi-view alignment:
- one 3D point per sample after weighted multimodal fusion
- store per-modality confidence as glyph channels

3. Graph-structured learning:
- render graph neighborhoods as 3D overlays (edges/pathways)

4. Foundation models:
- project transformer embeddings into 3D for monitoring drift and domain shift

5. Generative synthesis:
- show generated/counterfactual samples with distinct shape and confidence envelope

## Constraint Handling in 3D

- Batch entanglement: color points by batch and inspect geometric separation
- Modality asymmetry: encode confidence as opacity/size
- Causal ambiguity: visually distinguish observational edges vs perturbation edges
- Finite data: display density maps and sparse regions as low-confidence zones

## Operational Use

- Human-in-the-loop review of cluster boundaries
- Drift detection dashboard (weekly embedding shifts)
- Decision checkpoint before publishing downstream hypotheses
