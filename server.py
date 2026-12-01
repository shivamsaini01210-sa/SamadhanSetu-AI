"""
SamadhanSetu AI — Full-Stack Python REST Backend & Static Server
Zero external pip dependencies: uses Python 3.12 stdlib (http.server + sqlite3)
with SQLite persistence, PII redaction guardrails, bilingual NLP/F1, and Gemini AI.
"""

import json
import os
import re
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, unquote, urlparse

from backend.database import Database
from backend import nlp_service

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_DB_PATH = os.path.join(ROOT_DIR, "data", "samadhansetu.db")
DEFAULT_SEED_PATH = os.path.join(ROOT_DIR, "data", "grievances_sample.json")

_DB_INSTANCE = None


def get_db(db_path: str = DEFAULT_DB_PATH) -> Database:
    global _DB_INSTANCE
    if _DB_INSTANCE is None or _DB_INSTANCE.db_path != db_path:
        _DB_INSTANCE = Database(db_path, DEFAULT_SEED_PATH)
    return _DB_INSTANCE


def redact_pii(text: str) -> dict:
    """Compatibility helper returning server-style redaction summary."""
    res = nlp_service.redact_pii(text)
    return {
        "redacted_text": res["redactedText"],
        "pii_count": res["piiCount"],
        "types": [f["type"] for f in res["findings"]],
    }


def make_handler(db: Database):
    class SamadhanHandler(SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=ROOT_DIR, **kwargs)

        def log_message(self, format, *args):
            # Keep clean concise request logging
            super().log_message(format, *args)

        def _send_json(self, payload: dict | list, status: int = 200):
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.end_headers()
            self.wfile.write(body)

        def _read_json_body(self) -> dict | None:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length).decode("utf-8", errors="replace") if length > 0 else "{}"
            try:
                return json.loads(raw)
            except json.JSONDecodeError:
                return None

        def do_OPTIONS(self):
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.end_headers()

        def do_GET(self):
            parsed = urlparse(self.path)
            qs = parse_qs(parsed.query)
            path = parsed.path

            if path == "/api/health":
                self._send_json({
                    "status": "ok",
                    "service": "SamadhanSetu AI",
                    "backend": "Python + SQLite",
                    "geminiConfigured": bool((os.environ.get("GEMINI_API_KEY") or "").strip()),
                    "advisory_only": True,
                })
                return

            if path == "/api/dataset":
                meta = db.get_meta()
                clusters = db.get_clusters()
                grievances = db.get_grievances()
                self._send_json({
                    "meta": meta.get("bundle_meta", {}),
                    "cluster_count": len(clusters),
                    "record_count": len(grievances),
                })
                return

            if path == "/api/overview":
                district = qs.get("district", ["ALL"])[0]
                department = qs.get("department", ["ALL"])[0]
                meta = db.get_meta()
                all_grievances = db.get_grievances()
                filtered = db.get_grievances(district=district, department=department)
                catalog = db.get_clusters()
                analyzed_clusters = nlp_service.analyze_clusters(filtered, catalog)
                f1_report = nlp_service.compute_macro_f1(all_grievances, "true_cluster_id")

                self._send_json({
                    "meta": meta.get("bundle_meta", {}),
                    "districts": meta.get("districts", {}),
                    "pilot_weeks": meta.get("pilot_weeks", []),
                    "cluster_catalog": catalog,
                    "clusters": analyzed_clusters,
                    "grievances": filtered,
                    "feedbackByCluster": db.get_feedback_map(),
                    "f1Report": f1_report,
                    "auditLog": db.get_audit_log(),
                })
                return

            if path == "/api/grievances":
                district = qs.get("district", ["ALL"])[0]
                department = qs.get("department", ["ALL"])[0]
                cluster_id = qs.get("cluster_id", ["ALL"])[0]
                self._send_json({"grievances": db.get_grievances(district, department, cluster_id)})
                return

            if path == "/api/audit":
                self._send_json({"auditLog": db.get_audit_log()})
                return

            super().do_GET()

        def do_POST(self):
            parsed = urlparse(self.path)
            path = parsed.path
            payload = self._read_json_body()
            if payload is None:
                self._send_json({"error": "Invalid JSON"}, status=400)
                return

            if path == "/api/redact":
                self._send_json(redact_pii(payload.get("text", "")))
                return

            if path == "/api/grievances/analyze":
                raw_text = payload.get("text", "")
                district = payload.get("district", "Bhopal")
                ward = payload.get("ward", "")
                pii = nlp_service.redact_pii(raw_text)
                cls = nlp_service.classify_grievance(raw_text)
                dups = nlp_service.find_near_duplicates(raw_text, district, ward, db.get_grievances(), top_k=3)
                self._send_json({"pii": pii, "classification": cls, "duplicates": dups})
                return

            if path == "/api/grievances":
                raw_text = (payload.get("text") or "").strip()
                if not raw_text:
                    self._send_json({"error": "Grievance text is required"}, status=400)
                    return

                district = payload.get("district", "Bhopal")
                ward = payload.get("ward", "Kolar Ward 80")
                stt_consented = bool(payload.get("stt_consented", False))

                pii = nlp_service.redact_pii(raw_text)
                cls = nlp_service.classify_grievance(raw_text)
                corpus = db.get_grievances()
                dups = nlp_service.find_near_duplicates(raw_text, district, ward, corpus, top_k=3)

                cluster_id = cls["clusterId"] if cls["clusterId"] != "RC-GEN-00" else "RC-PHE-01"
                new_id = f"CM181-2026-{1200 + len(corpus)}"
                ticket = {
                    "id": new_id,
                    "created_at": datetime.now().strftime("%Y-%m-%d %H:%M"),
                    "week": 10,
                    "district": district,
                    "ward": ward,
                    "lat": None,
                    "lon": None,
                    "language": cls["language"],
                    "channel": "181 Voice (Consented STT)" if stt_consented else "Live API Intake",
                    "stt_consented": stt_consented,
                    "raw_text": pii["redactedText"],  # Never persist raw unredacted PII
                    "true_department": cls["department"],
                    "true_category": cls["category"],
                    "true_cluster_id": cluster_id,
                    "status": "Reopened" if dups else "In Progress",
                    "reopen_count": 1 if dups else 0,
                    "is_repeat": bool(dups),
                    "parent_ticket_id": dups[0]["id"] if dups else None,
                    "resolution_note": "Queued via SamadhanSetu Python API",
                    "resolution_hours": 1,
                    "field_artifact_verified": False,
                    "cosmetic_closure_flag": False,
                }
                db.insert_grievance(ticket)
                audit = db.add_audit(
                    "TICKET_INGESTED",
                    "Python Guardrail API",
                    f"{pii['piiCount']} PII token(s) redacted",
                    f"Persisted {new_id} into {cluster_id} ({district} · {ward}) in SQLite.",
                )
                self._send_json({"ticket": ticket, "pii": pii, "classification": cls, "duplicates": dups, "audit": audit}, status=201)
                return

            if path == "/api/stt-consent":
                audit = db.add_audit(
                    "STT_CONSENT_GRANTED",
                    "Citizen Intake Desk",
                    "Zero Audio Stored",
                    "Explicit consent recorded for Hindi/English speech-to-text.",
                )
                self._send_json({"ok": True, "audit": audit})
                return

            m_synth = re.match(r"^/api/clusters/([A-Za-z0-9_-]+)/synthesize$", path)
            if m_synth:
                cid = unquote(m_synth.group(1))
                analyzed = nlp_service.analyze_clusters(db.get_grievances(), db.get_clusters())
                cluster = next((c for c in analyzed if c["cluster_id"] == cid), None)
                if not cluster:
                    self._send_json({"error": f"Cluster {cid} not found"}, status=404)
                    return
                api_key = payload.get("geminiApiKey", "")
                brief = nlp_service.synthesize_cluster(cluster, api_key)
                audit = db.add_audit(
                    "GENAI_SYNTHESIS",
                    brief["engine"],
                    "100% PII Redacted",
                    f"Synthesized root-cause brief & interventions for {cid} in {brief['latencyMs']}ms.",
                )
                self._send_json({"brief": brief, "audit": audit})
                return

            m_fb = re.match(r"^/api/clusters/([A-Za-z0-9_-]+)/feedback$", path)
            if m_fb:
                cid = unquote(m_fb.group(1))
                review_status = payload.get("reviewStatus", "Pending Review")
                action_status = payload.get("actionStatus", "Proposed")
                officer_note = (payload.get("officerNote") or "").strip()
                fb = db.upsert_feedback(cid, review_status, action_status, officer_note)
                suffix = f" ({officer_note})" if officer_note else ""
                audit = db.add_audit(
                    "OFFICER_FEEDBACK",
                    "Department Nodal Officer",
                    "Verified Redacted",
                    f"{cid}: Review={review_status}, Action={action_status}{suffix}",
                )
                self._send_json({"feedback": fb, "audit": audit})
                return

            if path == "/api/dataset/import":
                rows = payload.get("records")
                if not isinstance(rows, list) or not rows:
                    self._send_json({"error": "records array is required"}, status=400)
                    return

                corpus = db.get_grievances()
                imported = []
                total_pii = 0
                for idx, item in enumerate(rows[:250]):
                    raw_text = (item.get("raw_text") or item.get("text") or "").strip()
                    if not raw_text:
                        continue
                    district = (item.get("district") or "Bhopal").strip()
                    ward = (item.get("ward") or "Kolar Ward 80").strip()
                    pii = nlp_service.redact_pii(raw_text)
                    total_pii += pii["piiCount"]
                    cls = nlp_service.classify_grievance(raw_text)
                    cid = (item.get("true_cluster_id") or "").strip() or (cls["clusterId"] if cls["clusterId"] != "RC-GEN-00" else "RC-PHE-01")
                    new_id = (item.get("id") or "").strip() or f"CM181-IMP-{1500 + len(corpus) + idx}"
                    is_rep = str(item.get("is_repeat", "")).lower() in ("1", "true", "yes") or bool(item.get("reopen_count", 0))
                    cosmetic = str(item.get("cosmetic_closure_flag", "")).lower() in ("1", "true", "yes")
                    ticket = {
                        "id": new_id,
                        "created_at": (item.get("created_at") or datetime.now().strftime("%Y-%m-%d %H:%M")).strip(),
                        "week": int(item.get("week") or 10),
                        "district": district,
                        "ward": ward,
                        "lat": None,
                        "lon": None,
                        "language": item.get("language") or cls["language"],
                        "channel": item.get("channel") or "Batch CSV/JSON Import",
                        "stt_consented": True,
                        "raw_text": pii["redactedText"],
                        "true_department": item.get("true_department") or cls["department"],
                        "true_category": item.get("true_category") or cls["category"],
                        "true_cluster_id": cid,
                        "status": item.get("status") or ("Reopened" if is_rep else "In Progress"),
                        "reopen_count": int(item.get("reopen_count") or (1 if is_rep else 0)),
                        "is_repeat": is_rep,
                        "parent_ticket_id": item.get("parent_ticket_id"),
                        "resolution_note": item.get("resolution_note") or "Imported with automated PII redaction",
                        "resolution_hours": int(item.get("resolution_hours") or 12),
                        "field_artifact_verified": str(item.get("field_artifact_verified", "")).lower() in ("1", "true", "yes"),
                        "cosmetic_closure_flag": cosmetic,
                    }
                    try:
                        db.insert_grievance(ticket)
                        imported.append(ticket)
                    except Exception:
                        continue

                audit = db.add_audit(
                    "DATASET_IMPORTED",
                    "Batch Guardrail Importer",
                    f"{total_pii} PII token(s) redacted",
                    f"Imported {len(imported)} de-identified records into SQLite.",
                )
                self._send_json({"importedCount": len(imported), "piiRedacted": total_pii, "audit": audit}, status=201)
                return

            if path == "/api/dataset/reset":
                db.reset_to_seed()
                audit = db.add_audit(
                    "DATASET_RESET",
                    "Demo Controller",
                    "Verified Redacted",
                    "Reset SQLite database to baseline 165-ticket CM Helpline 181 seed.",
                )
                self._send_json({"ok": True, "audit": audit})
                return

            self._send_json({"error": "Not found"}, status=404)

    return SamadhanHandler


def run_server(port: int = 8080, db_path: str = DEFAULT_DB_PATH):
    db = get_db(db_path)
    host = "0.0.0.0" if os.environ.get("PORT") else "127.0.0.1"
    server = ThreadingHTTPServer((host, port), make_handler(db))
    print(f"SamadhanSetu AI Backend running at http://{host}:{port}/ (SQLite: {db_path})", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8080"))
    run_server(port)
