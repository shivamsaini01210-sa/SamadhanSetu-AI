"""Unit and full-stack integration tests for SamadhanSetu AI."""

import http.client
import json
import os
import sys
import tempfile
import threading
import unittest

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT_DIR)

import server  # noqa: E402
from backend.database import Database  # noqa: E402
from backend import nlp_service  # noqa: E402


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

    def test_pii_redaction_and_bilingual_nlp(self):
        raw = (
            "कोलार में पानी नहीं आ रहा। H.No. 42/B, Samagra ID: SMG9876543 "
            "(Caller: Ramesh Verma, Mob: 9876543210) test@example.com [ID ref: 1234 5678 9012]"
        )
        res = server.redact_pii(raw)
        self.assertNotIn("9876543210", res["redacted_text"])
        self.assertNotIn("Ramesh Verma", res["redacted_text"])
        self.assertNotIn("test@example.com", res["redacted_text"])
        self.assertNotIn("1234 5678 9012", res["redacted_text"])
        self.assertNotIn("SMG9876543", res["redacted_text"])
        self.assertNotIn("42/B", res["redacted_text"])
        self.assertGreaterEqual(res["pii_count"], 6)

        cls = nlp_service.classify_grievance(raw)
        self.assertEqual(cls["clusterId"], "RC-PHE-01")
        self.assertEqual(cls["language"], "hi")

    def test_unseen_bilingual_paraphrases_generalization(self):
        unseen = [
            ("RC-PHE-01", "Mohalla me tap water bilkul nahi aa raha 3 din se, borewell motor kharab hai."),
            ("RC-PHE-06", "पीने के नलों में गंदा और बदबूदार पानी आ रहा है, गंदगी मिली हुई है।"),
            ("RC-ENE-02", "Raat me baar-baar bijli trip ho rahi hai, voltage kam hone se equipment jal rahe."),
            ("RC-ENE-08", "Received an inflated electricity bill with wrong meter reading and average surcharge."),
            ("RC-FCS-03", "राशनकार्ड पर खाद्यान्न नहीं मिला, बायोमेट्रिक अंगूठा मशीन काम नहीं कर रही।"),
            ("RC-UAD-04", "Gali ka sewer chamber jaam hai, naale ki safai mahino se nahi hui."),
            ("RC-UAD-07", "सड़क पर खंभा लाइट बंद है, रात में पूरा अँधेरा रहता है।"),
            ("RC-REV-05", "Tehsil me khasre ka sudhar aur registry namantaran patwari ke paas pending hai."),
        ]
        for expected, text in unseen:
            pred = nlp_service.classify_grievance(text)
            self.assertEqual(pred["clusterId"], expected, f"Failed on: {text} -> {pred}")

    def test_full_backend_rest_api_and_sqlite_persistence(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            db_path = os.path.join(tmpdir, "test_samadhan.db")
            db = Database(db_path, server.DEFAULT_SEED_PATH)
            httpd = server.ThreadingHTTPServer(("127.0.0.1", 0), server.make_handler(db))
            port = httpd.server_address[1]
            t = threading.Thread(target=httpd.serve_forever, daemon=True)
            t.start()
            try:
                def call(method, path, body=None):
                    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
                    headers = {"Content-Type": "application/json"} if body is not None else {}
                    data = json.dumps(body).encode("utf-8") if body is not None else None
                    conn.request(method, path, body=data, headers=headers)
                    resp = conn.getresponse()
                    raw = resp.read().decode("utf-8")
                    conn.close()
                    return resp.status, raw

                status, raw = call("GET", "/api/health")
                self.assertEqual(status, 200)
                health = json.loads(raw)
                self.assertEqual(health["backend"], "Python + SQLite")
                self.assertTrue(health["advisory_only"])

                status, raw = call("GET", "/api/overview")
                self.assertEqual(status, 200)
                ov = json.loads(raw)
                self.assertGreaterEqual(len(ov["grievances"]), 165)
                self.assertEqual(len(ov["clusters"]), 8)
                self.assertGreater(ov["f1Report"]["macroF1"], 0.7)

                status, raw = call("POST", "/api/grievances/analyze", {
                    "text": "Subah 6 baje paani nahi aa raha, Mob: 9826012345",
                    "district": "Bhopal",
                    "ward": "Kolar Ward 80",
                })
                self.assertEqual(status, 200)
                ana = json.loads(raw)
                self.assertNotIn("9826012345", ana["pii"]["redactedText"])
                self.assertEqual(ana["classification"]["clusterId"], "RC-PHE-01")

                status, raw = call("POST", "/api/grievances", {
                    "text": "कोलार में पानी नहीं आ रहा Caller: Mohan, Mob: 9827098765",
                    "district": "Bhopal",
                    "ward": "Kolar Ward 80",
                    "stt_consented": True,
                })
                self.assertEqual(status, 201)
                created = json.loads(raw)
                self.assertNotIn("9827098765", created["ticket"]["raw_text"])

                status, raw = call("POST", "/api/clusters/RC-PHE-01/synthesize", {})
                self.assertEqual(status, 200)
                synth = json.loads(raw)
                self.assertTrue(synth["brief"]["advisoryOnly"])
                self.assertTrue(synth["brief"]["piiVerified"])

                status, raw = call("POST", "/api/clusters/RC-PHE-01/feedback", {
                    "reviewStatus": "Accepted",
                    "actionStatus": "Action Closed",
                    "officerNote": "Pump replaced & pressure verified",
                })
                self.assertEqual(status, 200)
                fb = json.loads(raw)
                self.assertEqual(fb["feedback"]["actionStatus"], "Action Closed")

                # Verify feedback and audit log persisted in SQLite
                status, raw = call("GET", "/api/overview")
                ov2 = json.loads(raw)
                self.assertEqual(ov2["feedbackByCluster"]["RC-PHE-01"]["actionStatus"], "Action Closed")
                self.assertGreaterEqual(len(ov2["auditLog"]), 6)

                # Verify batch CSV/JSON import with automatic PII redaction + reset
                status, raw = call("POST", "/api/dataset/import", {
                    "records": [
                        {"text": "Kolar me paani nahi aa raha Mob: 9811122233", "district": "Bhopal", "ward": "Kolar Ward 80"},
                        {"text": "Transformer spark aa raha hai H.No. 19", "district": "Indore", "ward": "Banganga Ward 18", "is_repeat": True},
                    ]
                })
                self.assertEqual(status, 201)
                imp = json.loads(raw)
                self.assertEqual(imp["importedCount"], 2)
                self.assertGreaterEqual(imp["piiRedacted"], 2)

                status, raw = call("POST", "/api/dataset/reset", {})
                self.assertEqual(status, 200)
                status, raw = call("GET", "/api/dataset")
                self.assertEqual(json.loads(raw)["record_count"], 165)
            finally:
                httpd.shutdown()
                httpd.server_close()


if __name__ == "__main__":
    unittest.main()
