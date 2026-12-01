"""
SamadhanSetu AI — SQLite Persistence Layer
Initializes and manages SQLite tables for grievances, root-cause clusters,
officer feedback decisions, and the immutable governance audit trail.
"""

from contextlib import contextmanager
import json
import os
import sqlite3
from datetime import datetime


DEFAULT_FEEDBACK = [
    ("RC-PHE-01", "Accepted", "In Progress", "Backup submersible dispatched to Kolar Ward 80.", "2026-11-30 14:20"),
    ("RC-ENE-02", "Accepted", "Action Closed", "DTR-14 phase load split completed; thermal check logged.", "2026-11-29 18:05"),
    ("RC-FCS-03", "Pending Review", "Proposed", "", None),
    ("RC-UAD-04", "Accepted", "Action Closed", "Jetting team cleared Ward 22 junction chambers with geo-photo.", "2026-11-28 16:40"),
    ("RC-REV-05", "Accepted", "Action Closed", "2-day Tehsil camp cleared 14 backlog files.", "2026-11-27 17:15"),
    ("RC-PHE-06", "Pending Review", "Proposed", "", None),
    ("RC-UAD-07", "Pending Review", "Proposed", "", None),
    ("RC-ENE-08", "Needs Revision", "Proposed", "Verify meter batch IDs with Jabalpur East division.", "2026-11-29 11:10"),
]

DEFAULT_AUDIT = [
    ("2026-11-30 14:20:11", "OFFICER_FEEDBACK", "EE, PHE Bhopal (Human-in-the-Loop)", "Verified Redacted", "Accepted root cause RC-PHE-01; dispatched backup pump to Kolar Ward 80."),
    ("2026-11-30 10:05:44", "TREND_ALERT_TRIGGERED", "Anomaly Detector v1.2", "N/A (Aggregated)", "Emerging spike detected on RC-PHE-06 (Contaminated Water, Indore) — TTI 14h."),
    ("2026-11-29 18:05:02", "ACTION_CLOSED", "AE, DISCOM Indore", "Verified Redacted", "Closed intervention for RC-ENE-02 after DTR-14 load balancing."),
    ("2026-11-29 09:12:30", "PII_REDACTION_BATCH", "Samadhan Guardrail Filter", "38 PII tokens masked", "Masked phone numbers, 12-digit IDs, and caller names prior to NLP/GenAI pipeline."),
]


def now_ts() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


class Database:
    def __init__(self, db_path: str, seed_json_path: str):
        self.db_path = db_path
        self.seed_json_path = seed_json_path
        os.makedirs(os.path.dirname(db_path), exist_ok=True)
        self._init_schema()
        self._seed_if_empty()

    @contextmanager
    def _connect(self):
        conn = sqlite3.connect(self.db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def _init_schema(self):
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS meta_store (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS grievances (
                    id TEXT PRIMARY KEY,
                    created_at TEXT NOT NULL,
                    week INTEGER NOT NULL,
                    district TEXT NOT NULL,
                    ward TEXT NOT NULL,
                    lat REAL,
                    lon REAL,
                    language TEXT NOT NULL,
                    channel TEXT NOT NULL,
                    stt_consented INTEGER NOT NULL DEFAULT 1,
                    raw_text TEXT NOT NULL,
                    true_department TEXT NOT NULL,
                    true_category TEXT NOT NULL,
                    true_cluster_id TEXT NOT NULL,
                    status TEXT NOT NULL,
                    reopen_count INTEGER NOT NULL DEFAULT 0,
                    is_repeat INTEGER NOT NULL DEFAULT 0,
                    parent_ticket_id TEXT,
                    resolution_note TEXT,
                    resolution_hours INTEGER NOT NULL DEFAULT 24,
                    field_artifact_verified INTEGER NOT NULL DEFAULT 0,
                    cosmetic_closure_flag INTEGER NOT NULL DEFAULT 0
                );

                CREATE TABLE IF NOT EXISTS clusters (
                    cluster_id TEXT PRIMARY KEY,
                    department TEXT NOT NULL,
                    category TEXT NOT NULL,
                    root_cause TEXT NOT NULL,
                    preferred_district TEXT NOT NULL,
                    preferred_wards TEXT NOT NULL,
                    severity TEXT NOT NULL,
                    emerging_week INTEGER NOT NULL,
                    intervention_short TEXT NOT NULL,
                    intervention_systemic TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS officer_feedback (
                    cluster_id TEXT PRIMARY KEY,
                    review_status TEXT NOT NULL,
                    action_status TEXT NOT NULL,
                    officer_note TEXT,
                    updated_at TEXT
                );

                CREATE TABLE IF NOT EXISTS audit_log (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    ts TEXT NOT NULL,
                    event_type TEXT NOT NULL,
                    actor TEXT NOT NULL,
                    pii_status TEXT NOT NULL,
                    details TEXT NOT NULL
                );
                """
            )

    def _seed_if_empty(self):
        with self._connect() as conn:
            row = conn.execute("SELECT COUNT(*) AS cnt FROM grievances").fetchone()
            if row["cnt"] > 0:
                return

            if not os.path.exists(self.seed_json_path):
                return

            with open(self.seed_json_path, "r", encoding="utf-8") as f:
                bundle = json.load(f)

            conn.execute(
                "INSERT OR REPLACE INTO meta_store (key, value) VALUES (?, ?)",
                ("bundle_meta", json.dumps(bundle["meta"], ensure_ascii=False)),
            )
            conn.execute(
                "INSERT OR REPLACE INTO meta_store (key, value) VALUES (?, ?)",
                ("districts", json.dumps(bundle["districts"], ensure_ascii=False)),
            )
            conn.execute(
                "INSERT OR REPLACE INTO meta_store (key, value) VALUES (?, ?)",
                ("pilot_weeks", json.dumps(bundle["pilot_weeks"], ensure_ascii=False)),
            )

            for c in bundle["clusters"]:
                conn.execute(
                    """
                    INSERT OR REPLACE INTO clusters (
                        cluster_id, department, category, root_cause, preferred_district,
                        preferred_wards, severity, emerging_week, intervention_short, intervention_systemic
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        c["cluster_id"],
                        c["department"],
                        c["category"],
                        c["root_cause"],
                        c["preferred_district"],
                        json.dumps(c["preferred_wards"], ensure_ascii=False),
                        c["severity"],
                        c["emerging_week"],
                        c["intervention_short"],
                        c["intervention_systemic"],
                    ),
                )

            for g in bundle["grievances"]:
                conn.execute(
                    """
                    INSERT OR REPLACE INTO grievances (
                        id, created_at, week, district, ward, lat, lon, language, channel,
                        stt_consented, raw_text, true_department, true_category, true_cluster_id,
                        status, reopen_count, is_repeat, parent_ticket_id, resolution_note,
                        resolution_hours, field_artifact_verified, cosmetic_closure_flag
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        g["id"],
                        g["created_at"],
                        int(g["week"]),
                        g["district"],
                        g["ward"],
                        g.get("lat"),
                        g.get("lon"),
                        g["language"],
                        g["channel"],
                        1 if g.get("stt_consented", True) else 0,
                        g["raw_text"],
                        g["true_department"],
                        g["true_category"],
                        g["true_cluster_id"],
                        g["status"],
                        int(g.get("reopen_count", 0)),
                        1 if g.get("is_repeat") else 0,
                        g.get("parent_ticket_id"),
                        g.get("resolution_note", ""),
                        int(g.get("resolution_hours", 24)),
                        1 if g.get("field_artifact_verified") else 0,
                        1 if g.get("cosmetic_closure_flag") else 0,
                    ),
                )

            for cid, rev, act, note, upd in DEFAULT_FEEDBACK:
                conn.execute(
                    """
                    INSERT OR REPLACE INTO officer_feedback (cluster_id, review_status, action_status, officer_note, updated_at)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (cid, rev, act, note, upd),
                )

            for ts, etype, actor, pii, details in DEFAULT_AUDIT:
                conn.execute(
                    "INSERT INTO audit_log (ts, event_type, actor, pii_status, details) VALUES (?, ?, ?, ?, ?)",
                    (ts, etype, actor, pii, details),
                )

    def get_meta(self) -> dict:
        with self._connect() as conn:
            rows = conn.execute("SELECT key, value FROM meta_store").fetchall()
            out = {}
            for r in rows:
                out[r["key"]] = json.loads(r["value"])
            return out

    def get_clusters(self) -> list:
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM clusters").fetchall()
            res = []
            for r in rows:
                d = dict(r)
                d["preferred_wards"] = json.loads(d["preferred_wards"])
                res.append(d)
            return res

    def get_grievances(self, district: str = "ALL", department: str = "ALL", cluster_id: str = "ALL") -> list:
        query = "SELECT * FROM grievances WHERE 1=1"
        params = []
        if district and district != "ALL":
            query += " AND district = ?"
            params.append(district)
        if department and department != "ALL":
            query += " AND true_department = ?"
            params.append(department)
        if cluster_id and cluster_id != "ALL":
            query += " AND true_cluster_id = ?"
            params.append(cluster_id)
        query += " ORDER BY created_at DESC"

        with self._connect() as conn:
            rows = conn.execute(query, params).fetchall()
            res = []
            for r in rows:
                d = dict(r)
                d["stt_consented"] = bool(d["stt_consented"])
                d["is_repeat"] = bool(d["is_repeat"])
                d["field_artifact_verified"] = bool(d["field_artifact_verified"])
                d["cosmetic_closure_flag"] = bool(d["cosmetic_closure_flag"])
                res.append(d)
            return res

    def insert_grievance(self, ticket: dict) -> dict:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO grievances (
                    id, created_at, week, district, ward, lat, lon, language, channel,
                    stt_consented, raw_text, true_department, true_category, true_cluster_id,
                    status, reopen_count, is_repeat, parent_ticket_id, resolution_note,
                    resolution_hours, field_artifact_verified, cosmetic_closure_flag
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    ticket["id"],
                    ticket["created_at"],
                    int(ticket["week"]),
                    ticket["district"],
                    ticket["ward"],
                    ticket.get("lat"),
                    ticket.get("lon"),
                    ticket["language"],
                    ticket["channel"],
                    1 if ticket.get("stt_consented") else 0,
                    ticket["raw_text"],
                    ticket["true_department"],
                    ticket["true_category"],
                    ticket["true_cluster_id"],
                    ticket["status"],
                    int(ticket.get("reopen_count", 0)),
                    1 if ticket.get("is_repeat") else 0,
                    ticket.get("parent_ticket_id"),
                    ticket.get("resolution_note", ""),
                    int(ticket.get("resolution_hours", 1)),
                    1 if ticket.get("field_artifact_verified") else 0,
                    1 if ticket.get("cosmetic_closure_flag") else 0,
                ),
            )
        return ticket

    def get_feedback_map(self) -> dict:
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM officer_feedback").fetchall()
            return {
                r["cluster_id"]: {
                    "reviewStatus": r["review_status"],
                    "actionStatus": r["action_status"],
                    "officerNote": r["officer_note"] or "",
                    "updatedAt": r["updated_at"],
                }
                for r in rows
            }

    def upsert_feedback(self, cluster_id: str, review_status: str, action_status: str, officer_note: str) -> dict:
        ts = datetime.now().strftime("%Y-%m-%d %H:%M")
        with self._connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO officer_feedback (cluster_id, review_status, action_status, officer_note, updated_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (cluster_id, review_status, action_status, officer_note, ts),
            )
        return {
            "clusterId": cluster_id,
            "reviewStatus": review_status,
            "actionStatus": action_status,
            "officerNote": officer_note,
            "updatedAt": ts,
        }

    def add_audit(self, event_type: str, actor: str, pii_status: str, details: str) -> dict:
        ts = now_ts()
        with self._connect() as conn:
            conn.execute(
                "INSERT INTO audit_log (ts, event_type, actor, pii_status, details) VALUES (?, ?, ?, ?, ?)",
                (ts, event_type, actor, pii_status, details),
            )
        return {"ts": ts, "eventType": event_type, "actor": actor, "piiStatus": pii_status, "details": details}

    def get_audit_log(self, limit: int = 200) -> list:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT ts, event_type AS eventType, actor, pii_status AS piiStatus, details FROM audit_log ORDER BY id DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [dict(r) for r in rows]

    def reset_to_seed(self):
        with self._connect() as conn:
            conn.executescript(
                """
                DELETE FROM grievances;
                DELETE FROM clusters;
                DELETE FROM officer_feedback;
                DELETE FROM audit_log;
                """
            )
        self._seed_if_empty()
