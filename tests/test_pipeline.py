"""Unit and integration tests for SamadhanSetu AI."""

import http.client
import json
import os
import sys
import threading
import unittest

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT_DIR)

import server  # noqa: E402


class TestSamadhanPipeline(unittest.TestCase):
    def test_dataset_files_exist_and_valid(self):
        json_path = os.path.join(ROOT_DIR, "data", "grievances_sample.json")
        csv_path = os.path.join(ROOT_DIR, "data", "grievances_sample.csv")
        js_path = os.path.join(ROOT_DIR, "data.js")

        self.assertTrue(os.path.exists(json_path))
        self.assertTrue(os.path.exists(csv_path))
        self.assertTrue(os.path.exists(js_path))

        with open(json_path, "r", encoding="utf-8") as f:
            bundle = json.load(f)

        self.assertGreaterEqual(len(bundle["grievances"]), 150)
        self.assertEqual(len(bundle["clusters"]), 8)
        self.assertEqual(len(bundle["districts"]), 5)
        self.assertEqual(len(bundle["pilot_weeks"]), 10)

        languages = {g["language"] for g in bundle["grievances"]}
        self.assertTrue({"hi", "hinglish", "en"}.issubset(languages))

    def test_pii_redaction_masks_sensitive_entities(self):
        raw = "कोलार में पानी नहीं आ रहा। (Caller: Ramesh Verma, Mob: 9876543210) test@example.com [ID ref: 1234 5678 9012]"
        res = server.redact_pii(raw)
        self.assertNotIn("9876543210", res["redacted_text"])
        self.assertNotIn("Ramesh Verma", res["redacted_text"])
        self.assertNotIn("test@example.com", res["redacted_text"])
        self.assertNotIn("1234 5678 9012", res["redacted_text"])
        self.assertGreaterEqual(res["pii_count"], 4)

    def test_http_server_endpoints(self):
        httpd = server.ThreadingHTTPServer(("127.0.0.1", 0), server.SamadhanHandler)
        port = httpd.server_address[1]
        t = threading.Thread(target=httpd.serve_forever, daemon=True)
        t.start()
        try:
            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
            conn.request("GET", "/api/health")
            resp = conn.getresponse()
            self.assertEqual(resp.status, 200)
            health = json.loads(resp.read().decode("utf-8"))
            self.assertEqual(health["status"], "ok")
            self.assertTrue(health["advisory_only"])
            conn.close()

            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
            conn.request("GET", "/api/dataset")
            resp = conn.getresponse()
            self.assertEqual(resp.status, 200)
            ds = json.loads(resp.read().decode("utf-8"))
            self.assertEqual(ds["cluster_count"], 8)
            conn.close()

            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
            conn.request(
                "POST",
                "/api/redact",
                body=json.dumps({"text": "Caller: Anita, Mob: 9826012345"}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
            )
            resp = conn.getresponse()
            self.assertEqual(resp.status, 200)
            red = json.loads(resp.read().decode("utf-8"))
            self.assertNotIn("9826012345", red["redacted_text"])
            conn.close()

            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
            conn.request("GET", "/index.html")
            resp = conn.getresponse()
            self.assertEqual(resp.status, 200)
            html = resp.read().decode("utf-8")
            self.assertIn("SamadhanSetu AI", html)
            conn.close()
        finally:
            httpd.shutdown()
            httpd.server_close()


if __name__ == "__main__":
    unittest.main()
