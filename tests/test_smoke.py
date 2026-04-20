from __future__ import annotations

from app.analysis import MultiomicsAnalyzer
from app.io import load_modalities


def test_smoke_analysis() -> None:
    modalities = load_modalities(
        [
            {"name": "meta", "path": "data/meta.csv"},
            {"name": "transcriptomics", "path": "data/transcriptomics.csv"},
            {"name": "epigenomics", "path": "data/epigenomics.csv"},
            {"name": "proteomics", "path": "data/proteomics.csv"},
        ]
    )
    analyzer = MultiomicsAnalyzer(sample_id_col="sample_id", batch_col="batch")
    result = analyzer.analyze(modalities)

    assert result["summary"]["samples"] > 0
    assert len(result["modality_profiles"]) == 4
    assert "causal_engine" in result
    assert "top_candidates" in result["causal_engine"]
