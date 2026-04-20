from __future__ import annotations

from pathlib import Path

import pandas as pd


def load_modalities(modalities: list[dict]) -> dict[str, pd.DataFrame]:
    out: dict[str, pd.DataFrame] = {}
    for entry in modalities:
        name = entry["name"]
        path = Path(entry["path"]).expanduser().resolve()
        if not path.exists():
            raise FileNotFoundError(f"Modality file not found: {path}")
        df = pd.read_csv(path)
        out[name] = df
    return out
