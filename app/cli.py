from __future__ import annotations

import argparse
import json
from pathlib import Path

from .analysis import MultiomicsAnalyzer
from .io import load_modalities


def main() -> None:
    parser = argparse.ArgumentParser(description="Agentic Multiomics Integrator CLI")
    parser.add_argument("config", help="Path to JSON config request")
    parser.add_argument("--output", "-o", default="analysis_result.json", help="Output result JSON")
    args = parser.parse_args()

    cfg = json.loads(Path(args.config).read_text())
    modalities = load_modalities(cfg["modalities"])

    analyzer = MultiomicsAnalyzer(
        sample_id_col=cfg.get("sample_id_col", "sample_id"),
        batch_col=cfg.get("batch_col"),
        n_components=cfg.get("n_components", 10),
    )

    result = analyzer.analyze(modalities)
    Path(args.output).write_text(json.dumps(result, indent=2))
    print(f"Wrote analysis to {args.output}")


if __name__ == "__main__":
    main()
