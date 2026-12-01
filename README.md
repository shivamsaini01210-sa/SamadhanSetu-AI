# SamadhanSetu AI — Grievance Root-Cause Intelligence & Repeat-Complaint Prevention

> **PromptWars × DevLinkhub Submission · Problem Statement P1 (Flagship Software-Only)**
> Proposed Owner: Public Service Management Department · CM Helpline 181 · Line Departments (Madhya Pradesh)

## What We Built
**SamadhanSetu AI** shifts state grievance analytics from ticket-level classification to **root-cause clustering, repeat-location detection, resolution-quality auditing, and closed-loop preventive interventions**—with the core goal of reducing repeat complaints rather than merely closing tickets faster.

### Key Capabilities Implemented
1. **Bilingual Hindi / Hinglish / English NLP & Taxonomy Mapping (`nlp_engine.js`)**
   - Normalizes Devanagari Hindi, Romanized Hinglish (`"paani nahi aa raha"`), and English complaints into a 3-tier CM Helpline taxonomy (`Department -> Category -> Root-Cause Cluster`).
   - Computes real-time **Classification Macro F1 & Accuracy** across the synthetic 165-ticket pilot dataset.
2. **Root-Cause Clustering & Emerging Trend Alerts**
   - Groups seemingly isolated tickets into actionable infrastructure/SOP root-cause clusters (e.g., *submersible pump voltage sag in Kolar Ward 80–82*, *AEBAS biometric timeouts at Fair Price Shops*, *overloaded 11kV DTR-14*).
   - Computes rolling spike ratios and **Time-to-Identify (TTI)** for emerging issues.
3. **Resolution-Quality Signal Detection**
   - Flags **premature/cosmetic closures** (tickets closed in `<=16h` with generic phone/unreachable notes and no field-verification artifact) that drive 7-day repeat complaints.
4. **Duplicate & Near-Duplicate Detection + MP Geospatial Hotspot Map**
   - Cross-lingual concept bridging + character trigram Jaccard + ward/district proximity scoring.
   - Interactive **Madhya Pradesh 5-District Pilot Map** (Bhopal, Indore, Jabalpur, Gwalior, Ujjain) with clickable ward-level repeat-rate drill-downs.
5. **Consented Speech-to-Text (STT) & Real-Time PII Redaction Guardrail**
   - Mandatory **explicit consent gate** before enabling browser microphone (`hi-IN` / `en-IN`) or simulated 181 call audio transcription.
   - Automated **PII Redactor** (`redactPII`) masks 12-digit IDs/Aadhaar-like numbers, 10-digit Indian phone numbers, emails, and caller names before NLP or GenAI processing.
6. **Hybrid Generative AI Synthesis & Officer-in-the-Loop Feedback**
   - Generates **explainable root-cause briefs**, **48-hour tactical fixes**, **30-day systemic SOPs**, and **Hindi citizen advisories**.
   - Works **out-of-the-box without login or API keys** via the built-in Causal Synthesis Engine, and upgrades seamlessly to live **Google Gemini 2.5 Flash** when an optional session API key is supplied.
   - Department officers can **Accept**, **Request Revision**, **Reject**, or **Mark Preventive Action Closed**, dynamically updating acceptance & closure KPIs and appending to an exportable **Audit Trail**.

## Safety, Legal & Governance Guardrails
- **Advisory-Only Decision Support:** No automated adverse or punitive action against complainants or field officers.
- **Identity Protection:** Raw caller identifiers are stripped into `[REDACTED_PHONE]`, `[REDACTED_ID]`, `[REDACTED_NAME]`, `[REDACTED_EMAIL]` prior to LLM calls.
- **Full Auditability:** Every PII redaction, STT consent grant, GenAI synthesis, and officer sign-off is logged in the exportable Governance Audit Trail.

## Pilot Design (8–12 Weeks)
- **Scope:** 5 Madhya Pradesh districts (Bhopal, Indore, Jabalpur, Gwalior, Ujjain) across 5 line departments.
- **Phases:** Baseline (Weeks 1–4) → Shadow AI Mode (Weeks 5–7) → Officer-in-the-Loop Live Trial (Weeks 8–10).
- **Success Measures Tracked:** Classification Macro F1, Repeat Complaint Rate (`38.4% -> 17.8%` simulated trajectory), Time-to-Identify (`128h -> 14h`), Root-Cause Review Acceptance Rate, and Preventive Action Closure Rate.

## Project Structure
```text
├── index.html                  # Zero-login interactive dashboard (auto-connects to Python API or static fallback)
├── styles.css                  # Responsive civic-intelligence UI styles
├── data.js                     # Browser-ready synthetic de-identified CM Helpline 181 dataset
├── nlp_engine.js               # Client-side NLP, PII redactor & Gemini fallback (for static hosting)
├── app.js                      # Dashboard controller, MP SVG map, STT consent & feedback loop
├── server.py                   # Zero-dependency Python 3.12 REST API + static web server
├── backend/
│   ├── database.py             # SQLite persistence layer (grievances, clusters, feedback, audit_log)
│   └── nlp_service.py          # Server-side PII redactor, F1 evaluator, duplicate matcher & Gemini API
├── scripts/generate_dataset.py # Reproducible dataset generator (JSON, CSV, data.js)
├── data/                       # Synthetic JSON/CSV exports + auto-created samadhansetu.db
├── Dockerfile & render.yaml    # One-click backend deployment on Render / Railway / Docker
└── tests/test_pipeline.py      # Unit & full-stack REST + SQLite integration tests
```

## Backend REST API Endpoints (`server.py`)
- `GET /api/health` — Backend health, SQLite status, and server `GEMINI_API_KEY` check
- `GET /api/overview` — Live KPIs, analyzed clusters, Macro F1 report, grievances, feedback, and audit log
- `GET /api/grievances` — Filterable grievances (`?district=&department=&cluster_id=`)
- `POST /api/grievances/analyze` — PII redaction + Hindi/Hinglish/English taxonomy + duplicate matches
- `POST /api/grievances` — Redacts PII and persists safe grievance into SQLite + logs audit event
- `POST /api/clusters/:id/synthesize` — Server-side Gemini 2.5 Flash (or deterministic causal fallback) brief
- `POST /api/clusters/:id/feedback` — Persists officer review & intervention closure in SQLite
- `POST /api/stt-consent` & `GET /api/audit` — Consented STT & governance audit trail endpoints

## Quick Start (Local)
```powershell
# 1. Regenerate dataset (optional, already included)
python scripts/generate_dataset.py

# 2. Run unit & integration tests
python -m unittest discover -s tests -v

# 3. Start local web server (zero pip dependencies required)
python server.py
# Open http://127.0.0.1:8080/
```

## Live Deployment (Opens Without Login)
Because `index.html`, `styles.css`, `data.js`, `nlp_engine.js`, and `app.js` require **zero build step and zero login**, you can host the root folder directly on:
- **GitHub Pages:** Push repo → *Settings → Pages → Deploy from branch (`main` / root)*.
- **Netlify / Vercel / Cloudflare Pages:** Drag-and-drop or connect repo with empty build command and `.` output directory.
