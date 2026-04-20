---
layout: default
title: graph representation
---

# Graph Representation Mapping

## Why Graphs are Critical

Graphs encode explicit biological and agentic relations that vectors and KV alone cannot represent natively:
- gene-gene, protein-protein, pathway hierarchy
- sample-feature and sample-cluster memberships
- provenance: which tool, model, and evidence produced a claim

Preferred open-source path for this stack:
- `Apache AGE` as a Postgres graph extension (single-database operational model)
- `Neo4j Community` as an alternative separate graph engine

## Typed Node Model

- `Sample`
- `Modality`
- `Feature` (gene/protein/metabolite/peak)
- `Pathway`
- `Cluster`
- `Hypothesis`
- `Run`
- `Constraint`

## Typed Edges

- `MEASURED_IN` (Feature -> Sample)
- `BELONGS_TO_CLUSTER` (Sample -> Cluster)
- `PART_OF_PATHWAY` (Feature -> Pathway)
- `INTERACTS_WITH` (Feature -> Feature)
- `GENERATED_BY` (Hypothesis -> Run)
- `SUPPORTED_BY` (Hypothesis -> Sample/Feature/Pathway)
- `LIMITED_BY` (Hypothesis/Run -> Constraint)

## Pattern Mapping

1. Dimensionality reduction:
- connect `Sample` to `Cluster` and `Region` nodes after embedding/clustering

2. Multi-view alignment:
- link `Sample` to multiple `Modality` nodes with confidence edge weights

3. Graph learning:
- native execution layer for GNN-based reasoning and explainability

4. Foundation models:
- attach attention-derived relations as weighted candidate edges

5. Generative synthesis:
- represent synthetic outputs as nodes linked via `SYNTHESIZED_FROM`

## Constraint Handling in Graph

- Batch entanglement: `Run LIMITED_BY BatchEffect` with score attributes
- Modality asymmetry: edge weights on `Sample-HAS_MODALITY` per confidence
- Causal ambiguity: distinguish `ASSOCIATED_WITH` vs `CAUSALLY_SUPPORTED_BY`
- Finite data: annotate nodes/edges with support counts and uncertainty

## Example Cypher (Neo4j-style)

```cypher
MATCH (s:Sample)-[b:BELONGS_TO_CLUSTER]->(c:Cluster)
WHERE c.run_id = $run_id
RETURN c.id, count(s) AS cluster_size
ORDER BY cluster_size DESC;
```

```cypher
MATCH (h:Hypothesis)-[:LIMITED_BY]->(k:Constraint {name: "causal_ambiguity"})
RETURN h.id, h.statement, h.confidence;
```

## Practical Guidance

- Keep ontology stable and versioned
- Use graph as explainability and governance layer over vector retrieval
- Persist provenance on every inferred edge

## Postgres + Apache AGE Notes

- Keep canonical identifiers shared across stores (`run_id`, `sample_id`, `feature_id`)
- Mirror key graph entities in relational tables for analytics joins
- Use Cypher in AGE for path queries and hypothesis lineage inspection
