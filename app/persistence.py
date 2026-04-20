from __future__ import annotations

import json
import os
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

from .analysis import AnalysisArtifacts

try:
    import psycopg
except Exception:  # pragma: no cover
    psycopg = None


@dataclass
class PersistenceResult:
    enabled: bool
    persisted: bool
    run_id: str
    store: str
    message: str


class PostgresRepository:
    def __init__(self, dsn: str) -> None:
        if psycopg is None:
            raise RuntimeError("psycopg is not installed. Add 'psycopg[binary]' to dependencies.")
        self.dsn = dsn

    @staticmethod
    def from_env() -> "PostgresRepository | None":
        dsn = os.getenv("DATABASE_URL")
        if not dsn:
            return None
        return PostgresRepository(dsn=dsn)

    def ensure_schema(self) -> None:
        with psycopg.connect(self.dsn) as conn:
            with conn.cursor() as cur:
                cur.execute("CREATE EXTENSION IF NOT EXISTS vector;")
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS run_kv (
                      run_id text NOT NULL,
                      key text NOT NULL,
                      value jsonb NOT NULL,
                      created_at timestamptz NOT NULL DEFAULT now(),
                      PRIMARY KEY (run_id, key)
                    );
                    """
                )
                cur.execute("CREATE INDEX IF NOT EXISTS run_kv_value_gin_idx ON run_kv USING gin (value);")

                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS sample_embedding (
                      id text PRIMARY KEY,
                      run_id text NOT NULL,
                      sample_id text NOT NULL,
                      embedding vector NOT NULL,
                      metadata jsonb NOT NULL,
                      created_at timestamptz NOT NULL DEFAULT now()
                    );
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS graph_node (
                      node_id text PRIMARY KEY,
                      run_id text NOT NULL,
                      label text NOT NULL,
                      props jsonb NOT NULL,
                      created_at timestamptz NOT NULL DEFAULT now()
                    );
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS graph_edge (
                      edge_id text PRIMARY KEY,
                      run_id text NOT NULL,
                      src_node_id text NOT NULL,
                      dst_node_id text NOT NULL,
                      label text NOT NULL,
                      props jsonb NOT NULL,
                      created_at timestamptz NOT NULL DEFAULT now()
                    );
                    """
                )

                # HNSW may fail on some pgvector versions; keep best-effort.
                cur.execute("SAVEPOINT index_sp;")
                try:
                    cur.execute(
                        "CREATE INDEX IF NOT EXISTS sample_embedding_hnsw_idx "
                        "ON sample_embedding USING hnsw (embedding vector_cosine_ops);"
                    )
                    cur.execute("RELEASE SAVEPOINT index_sp;")
                except Exception:
                    cur.execute("ROLLBACK TO SAVEPOINT index_sp;")
                    cur.execute(
                        "CREATE INDEX IF NOT EXISTS sample_embedding_ivfflat_idx "
                        "ON sample_embedding USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);"
                    )
                    cur.execute("RELEASE SAVEPOINT index_sp;")

    def persist_run(
        self,
        run_id: str,
        request_payload: dict[str, Any],
        result: dict[str, Any],
        artifacts: AnalysisArtifacts,
    ) -> None:
        now = datetime.now(timezone.utc).isoformat()
        with psycopg.connect(self.dsn) as conn:
            with conn.cursor() as cur:
                self._upsert_kv(cur, run_id, "config", request_payload)
                self._upsert_kv(cur, run_id, "result", result)
                self._upsert_kv(
                    cur,
                    run_id,
                    "status",
                    {
                        "state": "completed",
                        "updated_at": now,
                        "samples": len(artifacts.sample_ids),
                        "embedding_dim": int(artifacts.embedding.shape[1]),
                    },
                )

                self._persist_vectors(cur, run_id, artifacts)
                self._persist_graph(cur, run_id, result, artifacts)

    def fetch_run(self, run_id: str) -> dict[str, Any] | None:
        with psycopg.connect(self.dsn) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT key, value FROM run_kv WHERE run_id=%s", (run_id,))
                rows = cur.fetchall()

        if not rows:
            return None

        payload: dict[str, Any] = {"run_id": run_id}
        for key, value in rows:
            payload[str(key)] = value
        return payload

    def nearest_neighbors(self, run_id: str, sample_id: str, k: int = 10) -> list[dict[str, Any]]:
        with psycopg.connect(self.dsn) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT embedding FROM sample_embedding WHERE run_id=%s AND sample_id=%s LIMIT 1",
                    (run_id, sample_id),
                )
                row = cur.fetchone()
                if not row:
                    return []

                query_vec = row[0]
                cur.execute(
                    """
                    SELECT sample_id, metadata, 1 - (embedding <=> %s::vector) AS cosine_similarity
                    FROM sample_embedding
                    WHERE run_id=%s
                    ORDER BY embedding <=> %s::vector
                    LIMIT %s
                    """,
                    (query_vec, run_id, query_vec, k),
                )
                rows = cur.fetchall()

        out: list[dict[str, Any]] = []
        for sid, metadata, sim in rows:
            out.append({"sample_id": sid, "cosine_similarity": float(sim), "metadata": metadata})
        return out

    def _upsert_kv(self, cur: Any, run_id: str, key: str, value: dict[str, Any]) -> None:
        cur.execute(
            """
            INSERT INTO run_kv (run_id, key, value)
            VALUES (%s, %s, %s::jsonb)
            ON CONFLICT (run_id, key)
            DO UPDATE SET value = EXCLUDED.value, created_at = now()
            """,
            (run_id, key, json.dumps(value)),
        )

    def _persist_vectors(self, cur: Any, run_id: str, artifacts: AnalysisArtifacts) -> None:
        for i, sample_id in enumerate(artifacts.sample_ids):
            vec = artifacts.embedding[i]
            vec_literal = "[" + ",".join(f"{float(v):.10f}" for v in vec.tolist()) + "]"
            metadata = {
                "run_id": run_id,
                "sample_id": sample_id,
                "cluster": int(artifacts.cluster_labels[i]),
                "batch": artifacts.batch_values[i] if artifacts.batch_values else None,
                "modality_confidence": artifacts.modality_confidence,
            }
            cur.execute(
                """
                INSERT INTO sample_embedding (id, run_id, sample_id, embedding, metadata)
                VALUES (%s, %s, %s, %s::vector, %s::jsonb)
                ON CONFLICT (id)
                DO UPDATE SET embedding = EXCLUDED.embedding, metadata = EXCLUDED.metadata, created_at = now()
                """,
                (
                    f"{run_id}:{sample_id}",
                    run_id,
                    sample_id,
                    vec_literal,
                    json.dumps(metadata),
                ),
            )

    def _persist_graph(self, cur: Any, run_id: str, result: dict[str, Any], artifacts: AnalysisArtifacts) -> None:
        run_node_id = f"run:{run_id}"
        cur.execute(
            """
            INSERT INTO graph_node (node_id, run_id, label, props)
            VALUES (%s, %s, %s, %s::jsonb)
            ON CONFLICT (node_id)
            DO UPDATE SET props = EXCLUDED.props, created_at = now()
            """,
            (run_node_id, run_id, "Run", json.dumps({"summary": result.get("summary", {})})),
        )

        for sample_id, label in zip(artifacts.sample_ids, artifacts.cluster_labels):
            sample_node_id = f"sample:{run_id}:{sample_id}"
            cluster_node_id = f"cluster:{run_id}:{label}"

            cur.execute(
                """
                INSERT INTO graph_node (node_id, run_id, label, props)
                VALUES (%s, %s, %s, %s::jsonb)
                ON CONFLICT (node_id)
                DO UPDATE SET props = EXCLUDED.props, created_at = now()
                """,
                (
                    sample_node_id,
                    run_id,
                    "Sample",
                    json.dumps({"sample_id": sample_id}),
                ),
            )
            cur.execute(
                """
                INSERT INTO graph_node (node_id, run_id, label, props)
                VALUES (%s, %s, %s, %s::jsonb)
                ON CONFLICT (node_id)
                DO UPDATE SET props = EXCLUDED.props, created_at = now()
                """,
                (
                    cluster_node_id,
                    run_id,
                    "Cluster",
                    json.dumps({"cluster_id": int(label)}),
                ),
            )
            cur.execute(
                """
                INSERT INTO graph_edge (edge_id, run_id, src_node_id, dst_node_id, label, props)
                VALUES (%s, %s, %s, %s, %s, %s::jsonb)
                ON CONFLICT (edge_id)
                DO UPDATE SET
                  src_node_id = EXCLUDED.src_node_id,
                  dst_node_id = EXCLUDED.dst_node_id,
                  label = EXCLUDED.label,
                  props = EXCLUDED.props,
                  created_at = now()
                """,
                (
                    f"edge:belongs:{run_id}:{sample_id}",
                    run_id,
                    sample_node_id,
                    cluster_node_id,
                    "BELONGS_TO_CLUSTER",
                    json.dumps({}),
                ),
            )

        for cname, cobj in result.get("constraints_assessment", {}).items():
            constraint_node_id = f"constraint:{run_id}:{cname}"
            cur.execute(
                """
                INSERT INTO graph_node (node_id, run_id, label, props)
                VALUES (%s, %s, %s, %s::jsonb)
                ON CONFLICT (node_id)
                DO UPDATE SET props = EXCLUDED.props, created_at = now()
                """,
                (
                    constraint_node_id,
                    run_id,
                    "Constraint",
                    json.dumps({"name": cname, "detail": cobj}),
                ),
            )
            cur.execute(
                """
                INSERT INTO graph_edge (edge_id, run_id, src_node_id, dst_node_id, label, props)
                VALUES (%s, %s, %s, %s, %s, %s::jsonb)
                ON CONFLICT (edge_id)
                DO UPDATE SET
                  src_node_id = EXCLUDED.src_node_id,
                  dst_node_id = EXCLUDED.dst_node_id,
                  label = EXCLUDED.label,
                  props = EXCLUDED.props,
                  created_at = now()
                """,
                (
                    f"edge:limited:{run_id}:{cname}",
                    run_id,
                    run_node_id,
                    constraint_node_id,
                    "LIMITED_BY",
                    json.dumps({}),
                ),
            )


def new_run_id() -> str:
    return f"run_{uuid.uuid4().hex[:12]}"
