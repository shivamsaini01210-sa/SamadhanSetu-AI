"""
SamadhanSetu AI — Lightweight Zero-Dependency Server & Guardrail API
Serves the static dashboard and exposes JSON endpoints for health check,
server-side PII redaction verification, and dataset inspection.
"""

import json
import os
import re
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))

PII_PATTERNS = [
    ("AADHAAR_OR_ID", re.compile(r"\[ID ref:\s*\d{4}[\s-]?\d{4}[\s-]?\d{4}\]|\b\d{4}[\s-]\d{4}[\s-]\d{4}\b", re.I), "[REDACTED_ID]"),
    ("PHONE", re.compile(r"(?:Mob\s*[:\-]?\s*)?(?:\+91[\s-]?)?\b[6-9]\d{9}\b", re.I), "[REDACTED_PHONE]"),
    ("EMAIL", re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"), "[REDACTED_EMAIL]"),
    ("PERSON_NAME", re.compile(r"(?:Caller|Name|नाम|शिकायतकर्ता)\s*[:\-]\s*[A-Za-z\u0900-\u097F][A-Za-z\u0900-\u097F .]{1,32}?(?=[,)\n]|$)", re.I), "Caller: [REDACTED_NAME]"),
]


def redact_pii(text: str) -> dict:
    """Redact Indian IDs, phone numbers, emails, and caller names from raw text."""
    redacted = text or ""
    found = []
    for ptype, regex, replacement in PII_PATTERNS:
        matches = regex.findall(redacted)
        if matches:
            found.extend([ptype] * len(matches))
            redacted = regex.sub(replacement, redacted)
    return {"redacted_text": redacted.strip(), "pii_count": len(found), "types": found}


class SamadhanHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT_DIR, **kwargs)

    def _send_json(self, payload: dict, status: int = 200):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/health":
            self._send_json({"status": "ok", "service": "SamadhanSetu AI", "advisory_only": True})
            return
        if parsed.path == "/api/dataset":
            data_path = os.path.join(ROOT_DIR, "data", "grievances_sample.json")
            if not os.path.exists(data_path):
                self._send_json({"error": "Dataset not generated"}, status=404)
                return
            with open(data_path, "r", encoding="utf-8") as f:
                bundle = json.load(f)
            self._send_json({"meta": bundle["meta"], "cluster_count": len(bundle["clusters"]), "record_count": len(bundle["grievances"])})
            return
        super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/redact":
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length).decode("utf-8", errors="replace")
            try:
                payload = json.loads(raw)
            except json.JSONDecodeError:
                self._send_json({"error": "Invalid JSON"}, status=400)
                return
            result = redact_pii(payload.get("text", ""))
            self._send_json(result)
            return
        self._send_json({"error": "Not found"}, status=404)


def run_server(port: int = 8080):
    server = ThreadingHTTPServer(("127.0.0.1", port), SamadhanHandler)
    print(f"SamadhanSetu AI running at http://127.0.0.1:{port}/")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8080"))
    run_server(port)
