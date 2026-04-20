from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd
from scipy.stats import t as student_t
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.impute import SimpleImputer
from sklearn.metrics import silhouette_score
from sklearn.preprocessing import StandardScaler


@dataclass
class ModalityProfile:
    name: str
    n_samples: int
    n_features: int
    sparsity: float
    missingness: float
    variance_median: float
    confidence: float


@dataclass
class AnalysisArtifacts:
    sample_ids: list[str]
    embedding: np.ndarray
    cluster_labels: list[int]
    modality_confidence: dict[str, float]
    batch_values: list[str] | None


class MultiomicsAnalyzer:
    """Rule-based agentic analyzer for multimodal multiomics data.

    The orchestrator selects and runs tools based on available metadata:
    - modality profiling
    - batch-effect risk scoring (if batch labels exist)
    - weighted multimodal fusion with mosaic support
    - clustering and feature-level explanation
    """

    def __init__(
        self,
        sample_id_col: str = "sample_id",
        batch_col: str | None = None,
        n_components: int = 10,
        random_state: int = 42,
    ) -> None:
        self.sample_id_col = sample_id_col
        self.batch_col = batch_col
        self.n_components = n_components
        self.random_state = random_state

    def analyze(self, modalities: dict[str, pd.DataFrame]) -> dict[str, Any]:
        result, _ = self._analyze_internal(modalities)
        return result

    def analyze_with_artifacts(self, modalities: dict[str, pd.DataFrame]) -> tuple[dict[str, Any], AnalysisArtifacts]:
        return self._analyze_internal(modalities)

    def _analyze_internal(self, modalities: dict[str, pd.DataFrame]) -> tuple[dict[str, Any], AnalysisArtifacts]:
        profiles = self._profile_modalities(modalities)
        merged = self._merge_modalities(modalities)
        embedding, explained, numeric_feature_count = self._build_weighted_embedding(merged, profiles)
        clustering = self._cluster_embedding(embedding)
        batch_report = self._batch_effect_risk(embedding, merged)
        top_features = self._top_cluster_features(merged, clustering["labels"])
        causal_engine = self._causal_engine(merged, clustering["labels"])

        result = {
            "summary": {
                "modalities": len(modalities),
                "samples": int(merged.shape[0]),
                "features_total": int(numeric_feature_count),
                "embedding_components": int(embedding.shape[1]),
                "embedding_variance_explained": explained,
            },
            "modality_profiles": [p.__dict__ for p in profiles],
            "batch_effect": batch_report,
            "clustering": {
                "n_clusters": clustering["k"],
                "silhouette": clustering["silhouette"],
                "cluster_sizes": clustering["sizes"],
            },
            "interpretability": {
                "top_features_by_cluster_signal": top_features,
            },
            "causal_engine": causal_engine,
            "constraints_assessment": self._constraints_assessment(profiles, batch_report),
            "recommendations": self._recommendations(profiles, batch_report, clustering["silhouette"]),
        }

        batch_values: list[str] | None = None
        if self.batch_col:
            batch_feature = f"meta__{self.batch_col}"
            if batch_feature in merged.columns:
                batch_values = merged[batch_feature].astype(str).fillna("NA").tolist()

        artifacts = AnalysisArtifacts(
            sample_ids=merged[self.sample_id_col].astype(str).fillna("NA").tolist(),
            embedding=embedding,
            cluster_labels=clustering["labels"],
            modality_confidence={p.name: p.confidence for p in profiles},
            batch_values=batch_values,
        )
        return result, artifacts

    def _profile_modalities(self, modalities: dict[str, pd.DataFrame]) -> list[ModalityProfile]:
        profiles: list[ModalityProfile] = []
        for name, df in modalities.items():
            num = df.select_dtypes(include=[np.number]).copy()
            if self.sample_id_col in num.columns:
                num = num.drop(columns=[self.sample_id_col], errors="ignore")
            if self.batch_col:
                num = num.drop(columns=[self.batch_col], errors="ignore")

            n_samples = len(df)
            n_features = max(1, num.shape[1])
            missingness = float(num.isna().mean().mean()) if not num.empty else 1.0

            arr = num.to_numpy(dtype=float) if not num.empty else np.array([[np.nan]])
            nonzero = np.count_nonzero(np.nan_to_num(arr, nan=0.0))
            total = arr.size
            sparsity = 1.0 - float(nonzero / total) if total else 1.0

            variances = np.nanvar(arr, axis=0) if num.shape[1] else np.array([0.0])
            variance_median = float(np.nanmedian(variances))

            # Confidence favors lower missingness/sparsity and reasonable variance.
            variance_term = float(np.tanh(max(variance_median, 0.0)))
            confidence = float(np.clip((1.0 - missingness) * (1.0 - sparsity) * (0.5 + 0.5 * variance_term), 0.01, 1.0))

            profiles.append(
                ModalityProfile(
                    name=name,
                    n_samples=n_samples,
                    n_features=n_features,
                    sparsity=sparsity,
                    missingness=missingness,
                    variance_median=variance_median,
                    confidence=confidence,
                )
            )
        return profiles

    def _merge_modalities(self, modalities: dict[str, pd.DataFrame]) -> pd.DataFrame:
        merged: pd.DataFrame | None = None
        for name, df in modalities.items():
            if self.sample_id_col not in df.columns:
                raise ValueError(f"Modality '{name}' is missing sample id column '{self.sample_id_col}'")

            cur = df.copy()
            cur.columns = [f"{name}__{c}" if c != self.sample_id_col else c for c in cur.columns]

            if merged is None:
                merged = cur
            else:
                merged = merged.merge(cur, on=self.sample_id_col, how="outer")

        if merged is None:
            raise ValueError("No modalities provided.")

        return merged

    def _build_weighted_embedding(
        self,
        merged: pd.DataFrame,
        profiles: list[ModalityProfile],
    ) -> tuple[np.ndarray, float, int]:
        feature_cols = [c for c in merged.columns if c != self.sample_id_col]
        x = merged[feature_cols].copy()
        x = x.select_dtypes(include=[np.number])

        # Modality-aware feature weighting for asymmetry handling.
        confidence_by_modality = {p.name: p.confidence for p in profiles}
        for col in x.columns:
            modality = col.split("__", 1)[0]
            x[col] = x[col] * confidence_by_modality.get(modality, 1.0)

        if x.shape[1] == 0:
            raise ValueError("No numeric feature columns found after loading modalities.")

        x_imp = SimpleImputer(strategy="median").fit_transform(x)
        x_scaled = StandardScaler().fit_transform(x_imp)

        max_components = max(2, min(self.n_components, x_scaled.shape[0] - 1, x_scaled.shape[1]))
        pca = PCA(n_components=max_components, random_state=self.random_state)
        embedding = pca.fit_transform(x_scaled)
        explained = float(np.sum(pca.explained_variance_ratio_))
        return embedding, explained, int(x.shape[1])

    def _cluster_embedding(self, embedding: np.ndarray) -> dict[str, Any]:
        if embedding.shape[0] < 4:
            return {
                "k": 1,
                "labels": [0] * embedding.shape[0],
                "silhouette": 0.0,
                "sizes": {"0": int(embedding.shape[0])},
            }

        best_k = 2
        best_score = -1.0
        best_labels = None

        upper_k = min(8, embedding.shape[0] - 1)
        for k in range(2, upper_k + 1):
            km = KMeans(n_clusters=k, n_init=20, random_state=self.random_state)
            labels = km.fit_predict(embedding)
            if len(np.unique(labels)) < 2:
                continue
            score = float(silhouette_score(embedding, labels))
            if score > best_score:
                best_score = score
                best_k = k
                best_labels = labels

        if best_labels is None:
            best_labels = np.zeros(embedding.shape[0], dtype=int)
            best_k = 1
            best_score = 0.0

        sizes = pd.Series(best_labels).value_counts().sort_index()
        return {
            "k": int(best_k),
            "labels": best_labels.tolist(),
            "silhouette": float(best_score),
            "sizes": {str(i): int(v) for i, v in sizes.items()},
        }

    def _batch_effect_risk(self, embedding: np.ndarray, merged: pd.DataFrame) -> dict[str, Any]:
        if not self.batch_col:
            return {"available": False, "message": "No batch column configured."}

        batch_feature = f"meta__{self.batch_col}"
        if batch_feature not in merged.columns:
            return {
                "available": False,
                "message": f"Batch column '{self.batch_col}' not found in merged data.",
            }

        batch = merged[batch_feature].astype(str).fillna("NA")
        if batch.nunique() < 2 or len(batch) < 4:
            return {
                "available": False,
                "message": "Insufficient batch diversity for risk scoring.",
            }

        batch_codes = pd.Categorical(batch).codes
        score = float(silhouette_score(embedding, batch_codes))
        risk = "high" if score > 0.30 else "moderate" if score > 0.15 else "low"
        return {
            "available": True,
            "batch_silhouette": score,
            "risk_level": risk,
            "interpretation": "Higher means embedding is separable by batch labels and technical entanglement risk is higher.",
        }

    def _top_cluster_features(self, merged: pd.DataFrame, labels: list[int], top_n: int = 15) -> list[dict[str, Any]]:
        feature_cols = [c for c in merged.columns if c != self.sample_id_col]
        x = merged[feature_cols].copy()
        x = x.select_dtypes(include=[np.number])
        if x.empty:
            return []

        x = pd.DataFrame(SimpleImputer(strategy="median").fit_transform(x), columns=x.columns)
        y = np.array(labels)

        if len(np.unique(y)) < 2:
            return []

        # One-way ANOVA-like score using between/within variance ratio.
        global_mean = x.mean(axis=0)
        between = np.zeros(x.shape[1], dtype=float)
        within = np.zeros(x.shape[1], dtype=float)

        for cl in np.unique(y):
            mask = y == cl
            xc = x.loc[mask]
            if xc.empty:
                continue
            n = xc.shape[0]
            mean_c = xc.mean(axis=0)
            between += n * np.square((mean_c - global_mean).to_numpy())
            within += np.square(xc - mean_c).sum(axis=0).to_numpy()

        score = between / (within + 1e-8)
        idx = np.argsort(score)[::-1][:top_n]

        out: list[dict[str, Any]] = []
        for i in idx:
            out.append(
                {
                    "feature": str(x.columns[i]),
                    "signal_score": float(score[i]),
                    "modality": str(x.columns[i].split("__", 1)[0]),
                }
            )
        return out

    def _causal_engine(self, merged: pd.DataFrame, cluster_labels: list[int]) -> dict[str, Any]:
        feature_cols = [c for c in merged.columns if c != self.sample_id_col]
        x = merged[feature_cols].copy().select_dtypes(include=[np.number])
        if x.shape[0] < 20 or x.shape[1] < 4:
            return {
                "available": False,
                "message": "Insufficient numeric samples/features for causal candidate scoring.",
                "causal_claim": "hypothesis_only",
                "top_candidates": [],
                "intervention_plan": [],
            }

        x = pd.DataFrame(SimpleImputer(strategy="median").fit_transform(x), columns=x.columns)
        modalities: dict[str, list[str]] = {}
        for col in x.columns:
            mod = col.split("__", 1)[0]
            modalities.setdefault(mod, []).append(col)

        ordered_modalities = sorted(modalities.keys(), key=self._modality_rank)
        if len(ordered_modalities) < 2:
            return {
                "available": False,
                "message": "Need at least two modalities for cross-modality causal scoring.",
                "causal_claim": "hypothesis_only",
                "top_candidates": [],
                "intervention_plan": [],
            }

        confounders = self._build_confounder_matrix(merged, cluster_labels)
        candidates: list[dict[str, Any]] = []

        for i in range(len(ordered_modalities) - 1):
            src_mod = ordered_modalities[i]
            dst_mod = ordered_modalities[i + 1]
            src_cols = self._top_variance_columns(x, modalities[src_mod], top_k=8)
            dst_cols = self._top_variance_columns(x, modalities[dst_mod], top_k=8)
            if not src_cols or not dst_cols:
                continue

            for src in src_cols:
                for dst in dst_cols:
                    effect, p_value = self._ols_effect(x[src].to_numpy(), x[dst].to_numpy(), confounders)
                    if effect is None or p_value is None:
                        continue
                    candidates.append(
                        {
                            "source_feature": src,
                            "target_feature": dst,
                            "source_modality": src_mod,
                            "target_modality": dst_mod,
                            "standardized_effect": float(effect),
                            "p_value": float(p_value),
                        }
                    )

        if not candidates:
            return {
                "available": False,
                "message": "No stable candidates found under confounder-adjusted criteria.",
                "causal_claim": "hypothesis_only",
                "top_candidates": [],
                "intervention_plan": [],
            }

        pvals = [c["p_value"] for c in candidates]
        qvals = self._fdr_bh(pvals)
        for c, q in zip(candidates, qvals):
            c["q_value"] = float(q)
            c["hypothesis_strength"] = self._hypothesis_strength(c["standardized_effect"], c["q_value"])
            c["intervention_hint"] = self._intervention_hint(c["source_modality"], c["source_feature"])

        ranked = sorted(
            candidates,
            key=lambda c: abs(c["standardized_effect"]) * (1.0 - min(c["q_value"], 1.0)),
            reverse=True,
        )
        top = ranked[:20]

        intervention_plan = []
        for c in top[:8]:
            intervention_plan.append(
                {
                    "target": c["source_feature"],
                    "source_modality": c["source_modality"],
                    "proposed_intervention": c["intervention_hint"],
                    "expected_downstream_readout": c["target_feature"],
                    "priority": c["hypothesis_strength"],
                }
            )

        return {
            "available": True,
            "message": "Confounder-adjusted cross-modality causal candidate scoring completed.",
            "causal_claim": "hypothesis_only",
            "method": {
                "estimator": "OLS with confounder adjustment",
                "multiple_testing": "Benjamini-Hochberg FDR",
                "modality_pairing": "adjacent in biological order",
            },
            "top_candidates": top,
            "intervention_plan": intervention_plan,
            "limitations": [
                "Observational inference only; causal direction is still hypothesis-level.",
                "Perturbation or longitudinal validation is required before mechanistic claims.",
            ],
        }

    def _build_confounder_matrix(self, merged: pd.DataFrame, cluster_labels: list[int]) -> np.ndarray:
        parts: list[np.ndarray] = []

        if cluster_labels:
            cl = pd.get_dummies(pd.Series(cluster_labels, dtype=int), prefix="cluster", drop_first=True)
            if cl.shape[1] > 0:
                parts.append(cl.to_numpy(dtype=float))

        if self.batch_col:
            batch_col = f"meta__{self.batch_col}"
            if batch_col in merged.columns:
                b = pd.get_dummies(merged[batch_col].astype(str).fillna("NA"), prefix="batch", drop_first=True)
                if b.shape[1] > 0:
                    parts.append(b.to_numpy(dtype=float))

        if not parts:
            return np.zeros((merged.shape[0], 0), dtype=float)
        return np.concatenate(parts, axis=1)

    def _top_variance_columns(self, x: pd.DataFrame, cols: list[str], top_k: int = 8) -> list[str]:
        if not cols:
            return []
        var = x[cols].var(axis=0).sort_values(ascending=False)
        return list(var.head(top_k).index)

    def _ols_effect(self, source: np.ndarray, target: np.ndarray, confounders: np.ndarray) -> tuple[float | None, float | None]:
        s = source.astype(float)
        y = target.astype(float)
        n = len(s)
        if n < 20:
            return None, None

        s = (s - np.mean(s)) / (np.std(s) + 1e-8)
        y = (y - np.mean(y)) / (np.std(y) + 1e-8)

        if confounders.shape[0] != n:
            return None, None

        c = confounders.copy()
        if c.shape[1] > 0:
            c = (c - np.mean(c, axis=0, keepdims=True)) / (np.std(c, axis=0, keepdims=True) + 1e-8)
            x = np.column_stack([np.ones(n), s, c])
        else:
            x = np.column_stack([np.ones(n), s])

        xtx_inv = np.linalg.pinv(x.T @ x)
        beta = xtx_inv @ x.T @ y
        resid = y - x @ beta
        dof = n - x.shape[1]
        if dof <= 2:
            return None, None

        sigma2 = float((resid @ resid) / dof)
        se = float(np.sqrt(max(sigma2 * xtx_inv[1, 1], 1e-12)))
        t_stat = float(beta[1] / se)
        p_value = float(2.0 * (1.0 - student_t.cdf(abs(t_stat), dof)))
        return float(beta[1]), p_value

    def _fdr_bh(self, pvals: list[float]) -> np.ndarray:
        p = np.asarray(pvals, dtype=float)
        n = p.size
        order = np.argsort(p)
        ranked = p[order]
        q = np.empty(n, dtype=float)
        prev = 1.0
        for i in range(n - 1, -1, -1):
            rank = i + 1
            val = min(prev, ranked[i] * n / rank)
            q[i] = val
            prev = val
        out = np.empty(n, dtype=float)
        out[order] = q
        return out

    def _hypothesis_strength(self, effect: float, q_value: float) -> str:
        ae = abs(effect)
        if q_value < 0.05 and ae > 0.35:
            return "high"
        if q_value < 0.15 and ae > 0.2:
            return "moderate"
        return "low"

    def _intervention_hint(self, modality: str, feature: str) -> str:
        mod = modality.lower()
        if mod in {"genomics", "dna"}:
            return f"CRISPR edit or allele-specific perturbation on '{feature}'."
        if mod in {"epigenomics"}:
            return f"Chromatin-state perturbation (CRISPRi/a or epigenetic modifier) for '{feature}'."
        if mod in {"transcriptomics", "rna"}:
            return f"Knockdown/overexpression experiment targeting transcript '{feature}'."
        if mod in {"proteomics", "protein"}:
            return f"Protein inhibition/activation assay for '{feature}'."
        if mod in {"metabolomics"}:
            return f"Metabolic flux or media perturbation associated with '{feature}'."
        return f"Targeted perturbation experiment for '{feature}'."

    def _modality_rank(self, name: str) -> tuple[int, str]:
        order = {
            "genomics": 0,
            "dna": 0,
            "epigenomics": 1,
            "transcriptomics": 2,
            "rna": 2,
            "proteomics": 3,
            "protein": 3,
            "metabolomics": 4,
            "cell": 5,
            "tissue": 6,
            "meta": 7,
        }
        return (order.get(name, 99), name)

    def _constraints_assessment(self, profiles: list[ModalityProfile], batch_report: dict[str, Any]) -> dict[str, Any]:
        avg_sparsity = float(np.mean([p.sparsity for p in profiles]))
        avg_missingness = float(np.mean([p.missingness for p in profiles]))

        modality_confidence = {p.name: p.confidence for p in profiles}
        confidence_range = float(max(modality_confidence.values()) - min(modality_confidence.values())) if modality_confidence else 0.0

        return {
            "batch_effect_entanglement": batch_report,
            "modality_asymmetry": {
                "confidence_by_modality": modality_confidence,
                "asymmetry_index": confidence_range,
            },
            "finite_data_regime": {
                "average_sparsity": avg_sparsity,
                "average_missingness": avg_missingness,
            },
            "causal_ambiguity": {
                "status": "present",
                "note": "Associational patterns only; causal claims require perturbation or longitudinal data.",
            },
        }

    def _recommendations(
        self,
        profiles: list[ModalityProfile],
        batch_report: dict[str, Any],
        cluster_silhouette: float,
    ) -> list[str]:
        recs: list[str] = []

        if batch_report.get("available") and batch_report.get("risk_level") in {"moderate", "high"}:
            recs.append("Run explicit batch-correction benchmarking before downstream biological interpretation.")

        low_conf = [p.name for p in profiles if p.confidence < 0.2]
        if low_conf:
            recs.append(f"Down-weight or denoise weak modalities: {', '.join(low_conf)}.")

        if cluster_silhouette < 0.1:
            recs.append("Representation quality is low; consider pathway-informed graph priors or supervised tasks.")
        else:
            recs.append("Cluster structure is usable; proceed with per-cluster marker and pathway enrichment analyses.")

        recs.append("Treat all outputs as hypothesis generation; validate with perturbation or temporal experiments.")
        return recs
