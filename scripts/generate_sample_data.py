from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd


rng = np.random.default_rng(42)


def main() -> None:
    out = Path("data")
    out.mkdir(parents=True, exist_ok=True)

    n = 240
    sample_ids = [f"S{i:04d}" for i in range(n)]
    cluster = rng.integers(0, 3, n)
    batch = rng.choice(["B1", "B2", "B3"], size=n, p=[0.4, 0.35, 0.25])

    # Transcriptomics-like (dense-ish, moderate noise)
    t = rng.normal(0, 1.0, size=(n, 40))
    t[:, :6] += cluster.reshape(-1, 1) * 1.2
    t += (batch == "B3").reshape(-1, 1) * 0.3
    t_df = pd.DataFrame(t, columns=[f"gene_{i}" for i in range(t.shape[1])])
    t_df.insert(0, "sample_id", sample_ids)

    # Epigenomics-like (sparse)
    e = rng.normal(0, 0.8, size=(n, 28))
    e[:, :5] += cluster.reshape(-1, 1) * 0.8
    mask = rng.uniform(size=e.shape) < 0.45
    e[mask] = 0.0
    e_df = pd.DataFrame(e, columns=[f"peak_{i}" for i in range(e.shape[1])])
    e_df.insert(0, "sample_id", sample_ids)

    # Proteomics-like (mosaic and missing)
    p = rng.normal(0, 1.2, size=(n, 20))
    p[:, :4] += cluster.reshape(-1, 1) * 1.0
    p_df = pd.DataFrame(p, columns=[f"prot_{i}" for i in range(p.shape[1])])
    keep = rng.uniform(size=n) > 0.2
    p_df = p_df.loc[keep].copy()
    p_df.insert(0, "sample_id", np.array(sample_ids)[keep])
    miss_mask = rng.uniform(size=p_df.iloc[:, 1:].shape) < 0.25
    p_df.iloc[:, 1:] = p_df.iloc[:, 1:].mask(miss_mask)

    meta = pd.DataFrame({"sample_id": sample_ids, "batch": batch, "latent_cluster": cluster})

    t_df.to_csv(out / "transcriptomics.csv", index=False)
    e_df.to_csv(out / "epigenomics.csv", index=False)
    p_df.to_csv(out / "proteomics.csv", index=False)
    meta.to_csv(out / "meta.csv", index=False)

    print("Generated sample data in data/")


if __name__ == "__main__":
    main()
