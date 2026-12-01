/**
 * SamadhanSetu AI — Interactive Dashboard Controller
 * Connects synthetic MP CM Helpline 181 dataset, bilingual NLP engine,
 * MP geospatial hotspot map, consented STT intake, Gemini GenAI synthesis,
 * officer feedback loop, and governance audit trail.
 */

(function () {
  "use strict";

  const DATA = window.SAMADHAN_DATA;
  const NLP = window.SamadhanNLP;

  if (!DATA || !NLP) {
    console.error("Missing SAMADHAN_DATA or SamadhanNLP");
    return;
  }

  const STATE = {
    backendConnected: false,
    serverGeminiConfigured: false,
    tickets: [...DATA.grievances],
    clusters: [],
    selectedClusterId: null,
    selectedGeoDistrict: "ALL",
    filterDistrict: "ALL",
    filterDepartment: "ALL",
    geminiApiKey: sessionStorage.getItem("samadhan_gemini_key") || "",
    briefCache: {},
    // Officer feedback state per cluster
    feedbackByCluster: {
      "RC-PHE-01": { reviewStatus: "Accepted", actionStatus: "In Progress", officerNote: "Backup submersible dispatched to Kolar Ward 80.", updatedAt: "2026-11-30 14:20" },
      "RC-ENE-02": { reviewStatus: "Accepted", actionStatus: "Action Closed", officerNote: "DTR-14 phase load split completed; thermal check logged.", updatedAt: "2026-11-29 18:05" },
      "RC-FCS-03": { reviewStatus: "Pending Review", actionStatus: "Proposed", officerNote: "", updatedAt: null },
      "RC-UAD-04": { reviewStatus: "Accepted", actionStatus: "Action Closed", officerNote: "Jetting team cleared Ward 22 junction chambers with geo-photo.", updatedAt: "2026-11-28 16:40" },
      "RC-REV-05": { reviewStatus: "Accepted", actionStatus: "Action Closed", officerNote: "2-day Tehsil camp cleared 14 backlog files.", updatedAt: "2026-11-27 17:15" },
      "RC-PHE-06": { reviewStatus: "Pending Review", actionStatus: "Proposed", officerNote: "", updatedAt: null },
      "RC-UAD-07": { reviewStatus: "Pending Review", actionStatus: "Proposed", officerNote: "", updatedAt: null },
      "RC-ENE-08": { reviewStatus: "Needs Revision", actionStatus: "Proposed", officerNote: "Verify meter batch IDs with Jabalpur East division.", updatedAt: "2026-11-29 11:10" }
    },
    auditLog: [
      {
        ts: "2026-11-30 14:20:11",
        eventType: "OFFICER_FEEDBACK",
        actor: "EE, PHE Bhopal (Human-in-the-Loop)",
        piiStatus: "Verified Redacted",
        details: "Accepted root cause RC-PHE-01; dispatched backup pump to Kolar Ward 80."
      },
      {
        ts: "2026-11-30 10:05:44",
        eventType: "TREND_ALERT_TRIGGERED",
        actor: "Anomaly Detector v1.2",
        piiStatus: "N/A (Aggregated)",
        details: "Emerging spike detected on RC-PHE-06 (Contaminated Water, Indore) — TTI 14h."
      },
      {
        ts: "2026-11-29 18:05:02",
        eventType: "ACTION_CLOSED",
        actor: "AE, DISCOM Indore",
        piiStatus: "Verified Redacted",
        details: "Closed intervention for RC-ENE-02 after DTR-14 load balancing."
      },
      {
        ts: "2026-11-29 09:12:30",
        eventType: "PII_REDACTION_BATCH",
        actor: "Samadhan Guardrail Filter",
        piiStatus: "38 PII tokens masked",
        details: "Masked phone numbers, 12-digit IDs, and caller names prior to NLP/GenAI pipeline."
      }
    ],
    f1Report: null,
    lastIntakeAnalysis: null
  };

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function nowTimestamp() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function logAudit(eventType, actor, piiStatus, details) {
    STATE.auditLog.unshift({
      ts: nowTimestamp(),
      eventType,
      actor,
      piiStatus,
      details
    });
    renderAuditTable();
    document.getElementById("banner-audit-count").textContent = `Audit Events: ${STATE.auditLog.length}`;
  }

  function getFilteredTickets() {
    return STATE.tickets.filter((t) => {
      if (STATE.filterDistrict !== "ALL" && t.district !== STATE.filterDistrict) return false;
      if (STATE.filterDepartment !== "ALL" && t.true_department !== STATE.filterDepartment) return false;
      return true;
    });
  }

  function recomputeModel() {
    const filtered = getFilteredTickets();
    STATE.clusters = NLP.analyzeClusters(filtered, DATA.clusters).filter((c) => c.ticketCount > 0);
    if (!STATE.selectedClusterId || !STATE.clusters.some((c) => c.cluster_id === STATE.selectedClusterId)) {
      STATE.selectedClusterId = STATE.clusters[0]?.cluster_id || null;
    }
    STATE.f1Report = NLP.computeMacroF1(STATE.tickets, "true_cluster_id");

    document.getElementById("filter-summary-text").textContent =
      `Showing ${filtered.length} de-identified tickets across ${STATE.clusters.length} active root-cause clusters`;
  }

  function renderAll() {
    recomputeModel();
    renderKPIs();
    renderTrendAlerts();
    renderQualitySignals();
    renderOverviewTable();
    renderClusterExplorer();
    renderGeospatialTab();
    renderPilotChart();
    renderF1Table();
    renderUnseenBenchmark();
    renderAuditTable();
    updateGenAIStatusUI();
    document.getElementById("banner-audit-count").textContent = `Audit Events: ${STATE.auditLog.length}`;
  }

  // ---------------- TAB 1: OVERVIEW ----------------
  function renderKPIs() {
    const filtered = getFilteredTickets();
    const total = filtered.length || 1;
    const repeats = filtered.filter((t) => t.is_repeat).length;
    const repeatRate = Math.round((repeats / total) * 100);
    const cosmetic = filtered.filter((t) => t.cosmetic_closure_flag).length;
    const cosmeticRate = Math.round((cosmetic / total) * 100);

    const reviewed = Object.values(STATE.feedbackByCluster).filter((f) => f.reviewStatus !== "Pending Review");
    const accepted = reviewed.filter((f) => f.reviewStatus === "Accepted");
    const acceptanceRate = reviewed.length ? Math.round((accepted.length / reviewed.length) * 100) : 0;

    const actionTotal = Object.values(STATE.feedbackByCluster).length;
    const actionClosed = Object.values(STATE.feedbackByCluster).filter((f) => f.actionStatus === "Action Closed").length;
    const actionClosureRate = Math.round((actionClosed / Math.max(1, actionTotal)) * 100);

    const avgTTI = STATE.clusters.length
      ? Math.round(STATE.clusters.reduce((s, c) => s + c.ttiHours, 0) / STATE.clusters.length)
      : 0;

    const kpis = [
      {
        label: "Repeat Complaint Rate",
        value: `${repeatRate}%`,
        delta: `${repeats} reopened/repeat of ${filtered.length} tickets`
      },
      {
        label: "Premature / Cosmetic Closures",
        value: `${cosmeticRate}%`,
        delta: `${cosmetic} closed without field artifact`
      },
      {
        label: "Avg Time-to-Identify Issue",
        value: `${avgTTI} hrs`,
        delta: "Down from 128h baseline (W1–W4)"
      },
      {
        label: "Classification Macro F1",
        value: STATE.f1Report ? STATE.f1Report.macroF1.toFixed(2) : "--",
        delta: `Accuracy ${(STATE.f1Report?.accuracy * 100 || 0).toFixed(1)}% (Hindi/Hinglish/EN)`
      },
      {
        label: "Root-Cause Review Acceptance",
        value: `${acceptanceRate}%`,
        delta: `${accepted.length}/${reviewed.length} reviewed clusters accepted`
      },
      {
        label: "Preventive Action Closure",
        value: `${actionClosureRate}%`,
        delta: `${actionClosed}/${actionTotal} interventions closed`
      }
    ];

    const grid = document.getElementById("kpi-grid");
    grid.innerHTML = kpis
      .map(
        (k) => `
      <div class="kpi-card">
        <div class="kpi-label">${escapeHtml(k.label)}</div>
        <div class="kpi-value">${escapeHtml(k.value)}</div>
        <div class="kpi-delta">${escapeHtml(k.delta)}</div>
      </div>`
      )
      .join("");
  }

  function renderTrendAlerts() {
    const alerts = STATE.clusters.filter((c) => c.isEmergingAlert);
    document.getElementById("alert-count-badge").textContent = `${alerts.length} Active Alerts`;
    const container = document.getElementById("trend-alerts-list");
    if (!alerts.length) {
      container.innerHTML = `<p class="muted-text">No active emerging spike alerts for current filter.</p>`;
      return;
    }

    container.innerHTML = alerts
      .slice(0, 5)
      .map(
        (c) => `
      <div class="alert-item ${c.severity === "Critical" ? "" : "medium"}" data-open-cluster="${escapeHtml(c.cluster_id)}">
        <div class="alert-top">
          <span>${escapeHtml(c.cluster_id)}: ${escapeHtml(c.category)}</span>
          <span class="badge ${c.severity === "Critical" ? "badge-danger" : "badge-warn"}">
            ${c.spikeRatio}x Surge · TTI ${c.ttiHours}h
          </span>
        </div>
        <div class="alert-meta">
          Hotspot: <strong>${escapeHtml(c.topHotspotWard)}</strong> · Repeat Rate: <strong>${c.repeatRate}%</strong> · ${escapeHtml(c.root_cause)}
        </div>
      </div>`
      )
      .join("");

    container.querySelectorAll("[data-open-cluster]").forEach((el) => {
      el.addEventListener("click", () => {
        STATE.selectedClusterId = el.getAttribute("data-open-cluster");
        switchTab("clusters");
        renderClusterExplorer();
      });
    });
  }

  function renderQualitySignals() {
    const filtered = getFilteredTickets();
    const total = filtered.length || 1;
    const cosmetic = filtered.filter((t) => t.cosmetic_closure_flag);
    const fastClosures = filtered.filter((t) => t.resolution_hours <= 16 && t.is_repeat);
    const verified = filtered.filter((t) => t.field_artifact_verified);

    const rows = [
      {
        label: "Closed <=16h & Reopened (Zero Field Visit Signal)",
        count: fastClosures.length,
        pct: Math.round((fastClosures.length / total) * 100)
      },
      {
        label: "Generic Phone/Unreachable Closure Notes",
        count: cosmetic.length,
        pct: Math.round((cosmetic.length / total) * 100)
      },
      {
        label: "Verified Field-Artifact Closures (Photo/Test/Receipt)",
        count: verified.length,
        pct: Math.round((verified.length / total) * 100)
      }
    ];

    const panel = document.getElementById("quality-signals-panel");
    panel.innerHTML = `
      <p class="muted-text" style="margin-top:0">
        Instead of optimizing closure speed, SamadhanSetu flags low-quality closures that cause citizens to call 181 repeatedly.
      </p>
      ${rows
        .map(
          (r) => `
        <div class="bar-row">
          <div class="bar-label">
            <span>${escapeHtml(r.label)}</span>
            <strong>${r.count} (${r.pct}%)</strong>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width:${Math.min(100, r.pct)}%"></div>
          </div>
        </div>`
        )
        .join("")}
      <div class="brief-subcard mt-12">
        <h4>Guardrail Reminder</h4>
        Quality signals highlight systemic SOP gaps (e.g., missing pressure-gauge photo or SMS receipt) and never trigger automated punitive action against field officers.
      </div>
    `;
  }

  function reviewBadge(status) {
    if (status === "Accepted") return `<span class="badge badge-success">Accepted</span>`;
    if (status === "Needs Revision") return `<span class="badge badge-warn">Needs Revision</span>`;
    if (status === "Rejected") return `<span class="badge badge-danger">Rejected</span>`;
    return `<span class="badge badge-neutral">Pending Review</span>`;
  }

  function renderOverviewTable() {
    const tbody = document.querySelector("#overview-cluster-table tbody");
    tbody.innerHTML = STATE.clusters
      .map((c) => {
        const fb = STATE.feedbackByCluster[c.cluster_id] || { reviewStatus: "Pending Review", actionStatus: "Proposed" };
        return `
        <tr>
          <td><strong>${escapeHtml(c.cluster_id)}</strong><br><span class="badge ${c.severity === "Critical" ? "badge-danger" : c.severity === "High" ? "badge-warn" : "badge-info"}">${escapeHtml(c.severity)}</span></td>
          <td><strong>${escapeHtml(c.department)}</strong><br><span class="muted-text">${escapeHtml(c.root_cause)}</span></td>
          <td>${escapeHtml(c.topHotspotWard)}<br><span class="muted-text">${c.topHotspotCount} tickets</span></td>
          <td>${c.ticketCount}</td>
          <td><strong>${c.repeatRate}%</strong></td>
          <td>${c.cosmeticRate}%</td>
          <td>${c.ttiHours}h</td>
          <td>${reviewBadge(fb.reviewStatus)}<br><span class="muted-text">${escapeHtml(fb.actionStatus)}</span></td>
          <td><button class="btn btn-xs btn-outline" data-inspect-cluster="${escapeHtml(c.cluster_id)}" type="button">Inspect</button></td>
        </tr>`;
      })
      .join("");

    tbody.querySelectorAll("[data-inspect-cluster]").forEach((btn) => {
      btn.addEventListener("click", () => {
        STATE.selectedClusterId = btn.getAttribute("data-inspect-cluster");
        switchTab("clusters");
        renderClusterExplorer();
      });
    });
  }

  // ---------------- TAB 2: ROOT-CAUSE CLUSTERS & INTERVENTIONS ----------------
  function renderClusterExplorer() {
    const listEl = document.getElementById("cluster-selector-list");
    const detailEl = document.getElementById("cluster-detail-pane");

    if (!STATE.clusters.length) {
      listEl.innerHTML = `<p class="muted-text">No clusters match the active filter.</p>`;
      detailEl.innerHTML = `<div class="card"><p class="muted-text">Reset filters to inspect clusters.</p></div>`;
      return;
    }

    listEl.innerHTML = STATE.clusters
      .map((c) => {
        const active = c.cluster_id === STATE.selectedClusterId ? "active" : "";
        return `
        <button class="cluster-nav-item ${active}" data-select-cluster="${escapeHtml(c.cluster_id)}" type="button">
          <div class="cluster-nav-title">
            <span>${escapeHtml(c.cluster_id)}</span>
            <span class="badge ${c.severity === "Critical" ? "badge-danger" : "badge-info"}">${c.repeatRate}% Repeat</span>
          </div>
          <div class="cluster-nav-sub">${escapeHtml(c.category)}</div>
          <div class="cluster-nav-sub">${escapeHtml(c.topHotspotWard)} · ${c.ticketCount} tickets</div>
        </button>`;
      })
      .join("");

    listEl.querySelectorAll("[data-select-cluster]").forEach((btn) => {
      btn.addEventListener("click", () => {
        STATE.selectedClusterId = btn.getAttribute("data-select-cluster");
        renderClusterExplorer();
      });
    });

    const cluster = STATE.clusters.find((c) => c.cluster_id === STATE.selectedClusterId) || STATE.clusters[0];
    const brief = STATE.briefCache[cluster.cluster_id] || NLP.buildDeterministicBrief(cluster);
    const fb = STATE.feedbackByCluster[cluster.cluster_id] || { reviewStatus: "Pending Review", actionStatus: "Proposed", officerNote: "" };

    detailEl.innerHTML = `
      <article class="card">
        <div class="card-header">
          <div>
            <h2>${escapeHtml(cluster.cluster_id)} — ${escapeHtml(cluster.category)}</h2>
            <p class="card-sub">${escapeHtml(cluster.department)} · Districts: ${escapeHtml(cluster.districtsAffected.join(", "))}</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            ${reviewBadge(fb.reviewStatus)}
            <span class="badge badge-info">Quality Score: ${cluster.resolutionQualityScore}/100</span>
          </div>
        </div>

        <div class="brief-box">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
            <div>
              <strong>Explainable Generative AI Synthesis</strong>
              <div class="muted-text">Engine: ${escapeHtml(brief.engine)} · PII Verified Redacted</div>
            </div>
            <button id="btn-run-genai-cluster" class="btn btn-sm btn-primary" type="button">
              ${STATE.geminiApiKey ? "Synthesize with Gemini 2.5 Flash" : "Regenerate Explainable Brief"}
            </button>
          </div>

          <div class="brief-grid">
            <div class="brief-subcard">
              <h4>1. Likely Service-Delivery Root Cause</h4>
              <p style="margin:0">${escapeHtml(brief.rootCauseNarrative)}</p>
            </div>
            <div class="brief-subcard">
              <h4>2. Resolution-Quality Failure Signal</h4>
              <p style="margin:0">${escapeHtml(brief.resolutionFailureSignal)}</p>
            </div>
            <div class="brief-subcard">
              <h4>3. Immediate Tactical Fix (48 Hours)</h4>
              <p style="margin:0">${escapeHtml(brief.shortTermAction)}</p>
            </div>
            <div class="brief-subcard">
              <h4>4. Systemic Preventive SOP (30 Days)</h4>
              <p style="margin:0">${escapeHtml(brief.systemicPrevention)}</p>
              <div class="muted-text mt-12"><strong>Impact:</strong> ${escapeHtml(brief.expectedRepeatReduction)}</div>
            </div>
          </div>

          <div class="brief-subcard mt-12">
            <h4>Bilingual Citizen Advisory (Hindi Preview)</h4>
            <p style="margin:0">${escapeHtml(brief.citizenAdvisoryHi)}</p>
          </div>
        </div>

        <div class="brief-box" style="border-left-color:#15803d;background:#f8fafc">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
            <strong>Preventive Intervention Impact Projection (Repeat Prevention Simulator)</strong>
            <span class="badge badge-success">${escapeHtml(brief.expectedRepeatReduction)}</span>
          </div>
          <div class="brief-grid">
            <div class="brief-subcard">
              <h4>Current Baseline</h4>
              <div><strong>${cluster.repeatRate}%</strong> repeat rate (${cluster.repeatCount} repeat calls)</div>
              <div class="muted-text">${cluster.cosmeticRate}% cosmetic closures without field check</div>
            </div>
            <div class="brief-subcard">
              <h4>Post-SOP Projection (4 Weeks)</h4>
              <div><strong>${Math.max(8, Math.round(cluster.repeatRate * 0.4))}%</strong> projected repeat rate</div>
              <div class="muted-text">~${Math.max(1, Math.round(cluster.repeatCount * 0.6))} repeat calls prevented/cycle</div>
            </div>
            <div class="brief-subcard">
              <h4>Reopen Chain Trace</h4>
              <div><strong>${cluster.tickets.filter((t) => t.parent_ticket_id).length}</strong> linked parent-reopen chains</div>
              <div class="muted-text">Avg turnaround: ${cluster.avgResHours}h · Hotspot: ${escapeHtml(cluster.topHotspotWard)}</div>
            </div>
          </div>
        </div>

        <div class="feedback-panel">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
            <strong>Officer-in-the-Loop Feedback &amp; Intervention Tracker</strong>
            <span class="badge badge-neutral">Current Action Status: ${escapeHtml(fb.actionStatus)}</span>
          </div>
          <div class="form-group mt-12">
            <label for="officer-note-input">Department Officer Verification / Field Note</label>
            <input id="officer-note-input" type="text" value="${escapeHtml(fb.officerNote || "")}" placeholder="Add field verification note, feeder ID, or reason for rejection..." />
          </div>
          <div class="action-row">
            <button class="btn btn-sm btn-success" id="btn-fb-accept" type="button">Accept Root Cause</button>
            <button class="btn btn-sm btn-outline" id="btn-fb-revise" type="button">Request Revision</button>
            <button class="btn btn-sm btn-danger" id="btn-fb-reject" type="button">Reject Diagnosis</button>
            <button class="btn btn-sm btn-primary" id="btn-fb-close-action" type="button">Mark Preventive Action Closed</button>
          </div>
        </div>

        <h3 class="mt-16" style="font-size:14px;margin-bottom:8px">De-identified Bilingual Evidence Tickets (${cluster.evidenceSamples.length} shown of ${cluster.ticketCount})</h3>
        <div class="stack-list">
          ${cluster.evidenceSamples
            .map(
              (t) => `
            <div class="ticket-quote">
              <div class="ticket-quote-head">
                <span><strong>${escapeHtml(t.id)}</strong> · ${escapeHtml(t.district)} / ${escapeHtml(t.ward)} · Lang: <code>${escapeHtml(t.language)}</code></span>
                <span>
                  <span class="badge ${t.status === "Reopened" ? "badge-danger" : "badge-neutral"}">${escapeHtml(t.status)}</span>
                  ${t.cosmetic_closure_flag ? `<span class="badge badge-warn">Cosmetic Closure Flag</span>` : ""}
                </span>
              </div>
              <div>${escapeHtml(t.redactedText)}</div>
              <div class="muted-text mt-12"><strong>Prior Closure Note:</strong> ${escapeHtml(t.resolution_note)}</div>
            </div>`
            )
            .join("")}
        </div>
      </article>
    `;

    document.getElementById("btn-run-genai-cluster").addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = "Synthesizing (PII-Redacted)...";
      let result = null;
      if (STATE.backendConnected) {
        try {
          const res = await fetch(`/api/clusters/${encodeURIComponent(cluster.cluster_id)}/synthesize`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ geminiApiKey: STATE.geminiApiKey })
          });
          if (res.ok) {
            const payload = await res.json();
            result = payload.brief;
            if (payload.audit) STATE.auditLog.unshift(payload.audit);
          }
        } catch (_err) {
          // Fall back to client-side engine
        }
      }
      if (!result) {
        result = await NLP.synthesizeWithGenAI(cluster, STATE.geminiApiKey);
        logAudit(
          "GENAI_SYNTHESIS",
          result.engine,
          "100% PII Redacted",
          `Synthesized root-cause brief & interventions for ${cluster.cluster_id} in ${result.latencyMs}ms.`
        );
      } else {
        renderAuditTable();
        document.getElementById("banner-audit-count").textContent = `Audit Events: ${STATE.auditLog.length}`;
      }
      STATE.briefCache[cluster.cluster_id] = result;
      renderClusterExplorer();
    });

    const saveFeedback = async (reviewStatus, actionStatus) => {
      const note = document.getElementById("officer-note-input").value.trim();
      if (STATE.backendConnected) {
        try {
          const res = await fetch(`/api/clusters/${encodeURIComponent(cluster.cluster_id)}/feedback`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ reviewStatus, actionStatus, officerNote: note })
          });
          if (res.ok) {
            const payload = await res.json();
            STATE.feedbackByCluster[cluster.cluster_id] = payload.feedback;
            if (payload.audit) STATE.auditLog.unshift(payload.audit);
            renderAll();
            return;
          }
        } catch (_err) {
          // Fallback to local state
        }
      }
      STATE.feedbackByCluster[cluster.cluster_id] = {
        reviewStatus,
        actionStatus,
        officerNote: note,
        updatedAt: nowTimestamp()
      };
      logAudit(
        "OFFICER_FEEDBACK",
        "Department Nodal Officer",
        "Verified Redacted",
        `${cluster.cluster_id}: Review=${reviewStatus}, Action=${actionStatus}${note ? ` (${note})` : ""}`
      );
      renderAll();
    };

    document.getElementById("btn-fb-accept").addEventListener("click", () => {
      const cur = STATE.feedbackByCluster[cluster.cluster_id]?.actionStatus || "Proposed";
      saveFeedback("Accepted", cur === "Proposed" ? "In Progress" : cur);
    });
    document.getElementById("btn-fb-revise").addEventListener("click", () => saveFeedback("Needs Revision", "Proposed"));
    document.getElementById("btn-fb-reject").addEventListener("click", () => saveFeedback("Rejected", "Dismissed"));
    document.getElementById("btn-fb-close-action").addEventListener("click", () => saveFeedback("Accepted", "Action Closed"));
  }

  // ---------------- TAB 3: GEOSPATIAL & DUPLICATE HOTSPOTS ----------------
  function renderGeospatialTab() {
    const mapWrap = document.getElementById("mp-map-container");
    const filtered = getFilteredTickets();

    const districtStats = Object.entries(DATA.districts).map(([name, info]) => {
      const dTickets = filtered.filter((t) => t.district === name);
      const repeats = dTickets.filter((t) => t.is_repeat).length;
      const repeatRate = dTickets.length ? Math.round((repeats / dTickets.length) * 100) : 0;
      const color = repeatRate >= 58 ? "#dc2626" : repeatRate >= 48 ? "#d97706" : "#16a34a";
      const radius = Math.max(14, Math.min(34, 12 + Math.round(dTickets.length * 0.45)));
      return { name, ...info, count: dTickets.length, repeats, repeatRate, color, radius };
    });

    // Schematic Madhya Pradesh boundary polygon + pilot district nodes
    mapWrap.innerHTML = `
      <svg viewBox="0 0 700 380" width="100%" role="img" aria-label="Madhya Pradesh Pilot Districts Hotspot Map">
        <defs>
          <linearGradient id="mpBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#e0f2fe" />
            <stop offset="100%" stop-color="#eff6ff" />
          </linearGradient>
        </defs>
        <path d="M 95,215 L 135,165 L 220,160 L 295,120 L 340,55 L 415,48 L 445,115 L 520,135 L 615,175 L 645,235 L 570,295 L 485,320 L 385,305 L 305,325 L 205,335 L 115,310 Z"
              fill="url(#mpBg)" stroke="#93c5fd" stroke-width="2.5" />
        <text x="350" y="362" text-anchor="middle" fill="#64748b" font-size="11" font-weight="600">
          Madhya Pradesh State Pilot Footprint (Click district node to inspect ward hotspots)
        </text>
        ${districtStats
          .map((d) => {
            const isSel = STATE.selectedGeoDistrict === d.name;
            return `
            <g class="geo-node" data-geo-district="${escapeHtml(d.name)}" style="cursor:pointer">
              <circle cx="${d.svg_x}" cy="${d.svg_y}" r="${d.radius + 7}" fill="${d.color}" fill-opacity="0.16" />
              <circle cx="${d.svg_x}" cy="${d.svg_y}" r="${d.radius}" fill="${d.color}" stroke="${isSel ? "#0f172a" : "#ffffff"}" stroke-width="${isSel ? 3 : 2}" />
              <text x="${d.svg_x}" y="${d.svg_y + 4}" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="700">${d.count}</text>
              <text x="${d.svg_x}" y="${d.svg_y + d.radius + 16}" text-anchor="middle" fill="#0f172a" font-size="12" font-weight="700">
                ${escapeHtml(d.name)} (${d.repeatRate}% repeat)
              </text>
            </g>`;
          })
          .join("")}
      </svg>
    `;

    mapWrap.querySelectorAll("[data-geo-district]").forEach((g) => {
      g.addEventListener("click", () => {
        const chosen = g.getAttribute("data-geo-district");
        STATE.selectedGeoDistrict = STATE.selectedGeoDistrict === chosen ? "ALL" : chosen;
        renderGeospatialTab();
      });
    });

    // Ward Breakdown
    const scopeTickets =
      STATE.selectedGeoDistrict === "ALL"
        ? filtered
        : filtered.filter((t) => t.district === STATE.selectedGeoDistrict);

    document.getElementById("geo-detail-title").textContent =
      STATE.selectedGeoDistrict === "ALL"
        ? "Top Ward-Level Repeat Hotspots (All 5 Districts)"
        : `${STATE.selectedGeoDistrict} — Ward Hotspot Breakdown`;

    const wardMap = {};
    for (const t of scopeTickets) {
      const key = `${t.district} · ${t.ward}`;
      if (!wardMap[key]) wardMap[key] = { total: 0, repeats: 0, cluster: t.true_cluster_id };
      wardMap[key].total++;
      if (t.is_repeat) wardMap[key].repeats++;
    }

    const wardList = Object.entries(wardMap)
      .map(([ward, s]) => ({
        ward,
        total: s.total,
        repeats: s.repeats,
        repeatRate: Math.round((s.repeats / s.total) * 100),
        cluster: s.cluster
      }))
      .sort((a, b) => b.repeats - a.repeats)
      .slice(0, 8);

    const maxCount = Math.max(1, ...wardList.map((w) => w.total));
    document.getElementById("geo-ward-breakdown").innerHTML = wardList.length
      ? wardList
          .map(
            (w) => `
          <div class="bar-row">
            <div class="bar-label">
              <span><strong>${escapeHtml(w.ward)}</strong> <span class="badge badge-neutral">${escapeHtml(w.cluster)}</span></span>
              <span>${w.repeats} repeats / ${w.total} total (${w.repeatRate}%)</span>
            </div>
            <div class="bar-track">
              <div class="bar-fill" style="width:${Math.round((w.total / maxCount) * 100)}%"></div>
            </div>
          </div>`
          )
          .join("")
      : `<p class="muted-text">No ward data for current filter.</p>`;

    // Duplicate & Near-Duplicate Explorer
    const sampleAnchor = scopeTickets.find((t) => t.is_repeat) || scopeTickets[0];
    const dupEl = document.getElementById("duplicate-pairs-list");
    if (!sampleAnchor) {
      dupEl.innerHTML = `<p class="muted-text">No records available.</p>`;
      return;
    }

    const matches = NLP.findNearDuplicates(
      sampleAnchor.raw_text,
      sampleAnchor.district,
      sampleAnchor.ward,
      scopeTickets.filter((t) => t.id !== sampleAnchor.id),
      4
    );

    dupEl.innerHTML = `
      <div class="brief-subcard">
        <h4>Anchor Grievance: ${escapeHtml(sampleAnchor.id)} (${escapeHtml(sampleAnchor.district)} · ${escapeHtml(sampleAnchor.ward)})</h4>
        <p style="margin:0">${escapeHtml(NLP.redactPII(sampleAnchor.raw_text).redactedText)}</p>
      </div>
      ${matches
        .map(
          (m) => `
        <div class="ticket-quote">
          <div class="ticket-quote-head">
            <span><strong>${escapeHtml(m.id)}</strong> · ${escapeHtml(m.district)} / ${escapeHtml(m.ward)}</span>
            <span>
              <span class="badge ${m.similarity >= 0.65 ? "badge-danger" : "badge-info"}">${Math.round(m.similarity * 100)}% Match (${escapeHtml(m.matchType)})</span>
              <span class="badge badge-neutral">${escapeHtml(m.clusterId)}</span>
            </span>
          </div>
          <div>${escapeHtml(m.redactedText)}</div>
        </div>`
        )
        .join("")}
    `;
  }

  // ---------------- TAB 4: BILINGUAL INTAKE, STT & PII GUARDRAILS ----------------
  const PRESETS = {
    hi_water: {
      district: "Bhopal",
      ward: "Kolar Ward 80",
      text: "कोलार वार्ड 80 में पिछले 4 दिन से सुबह नल में पानी नहीं आ रहा है, मोटर जलने से सप्लाई बंद है। (Caller: Rajesh Sharma, Mob: 9826012345)"
    },
    hinglish_power: {
      district: "Indore",
      ward: "Banganga Ward 18",
      text: "Sham 7 baje roz light trip ho rahi hai, transformer se spark aa raha hai aur lineman ne bina check kiye complaint close kar di. [ID ref: 4321 8765 1098]"
    },
    en_pds: {
      district: "Jabalpur",
      ward: "Adhartal Ward 44",
      text: "PDS ration dealer turning away families citing AEBAS biometric server timeout during 11 AM. Contact: anita.test@example.com, 9893011223"
    },
    hi_revenue: {
      district: "Ujjain",
      ward: "Nanakheda Ward 48",
      text: "नामांतरण आवेदन 60 दिन से तहसील में लंबित है, पटवारी रिपोर्ट जमा नहीं हुई और बिना सूचना के शिकायत बंद कर दी।"
    }
  };

  function populateIntakeWards() {
    const d = document.getElementById("intake-district").value;
    const wardSel = document.getElementById("intake-ward");
    const wards = DATA.districts[d]?.wards || [];
    wardSel.innerHTML = wards.map((w) => `<option value="${escapeHtml(w)}">${escapeHtml(w)}</option>`).join("");
  }

  async function runIntakeAnalysis() {
    const rawText = document.getElementById("intake-text").value.trim();
    const district = document.getElementById("intake-district").value;
    const ward = document.getElementById("intake-ward").value;
    const out = document.getElementById("intake-analysis-output");

    if (!rawText) {
      out.innerHTML = `<p class="muted-text">Enter or load a sample grievance to inspect PII redaction, bilingual taxonomy mapping, and near-duplicate matching.</p>`;
      return;
    }

    let pii = null;
    let cls = null;
    let dups = null;
    let sourceLabel = "Client NLP Engine";

    if (STATE.backendConnected) {
      try {
        const res = await fetch("/api/grievances/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: rawText, district, ward })
        });
        if (res.ok) {
          const data = await res.json();
          pii = data.pii;
          cls = data.classification;
          dups = data.duplicates;
          sourceLabel = "Python Backend API";
        }
      } catch (_err) {
        // Fallback to local engine
      }
    }

    if (!pii) {
      pii = NLP.redactPII(rawText);
      cls = NLP.classifyGrievance(rawText);
      dups = NLP.findNearDuplicates(rawText, district, ward, STATE.tickets, 3);
    }

    STATE.lastIntakeAnalysis = { rawText, district, ward, pii, cls, dups };

    const highlightedRedacted = escapeHtml(pii.redactedText).replace(
      /(\[REDACTED_[A-Z_]+\])/g,
      `<span class="pii-token">$1</span>`
    );

    out.innerHTML = `
      <div class="brief-subcard">
        <h4>Step 1 · Real-Time PII Redaction Guardrail (${pii.piiCount} sensitive entity masked · ${escapeHtml(sourceLabel)})</h4>
        <div class="diff-box">${highlightedRedacted}</div>
      </div>

      <div class="brief-grid mt-12">
        <div class="brief-subcard">
          <h4>Step 2 · Bilingual Taxonomy Mapping</h4>
          <div><strong>Cluster:</strong> ${escapeHtml(cls.clusterId)}</div>
          <div><strong>Department:</strong> ${escapeHtml(cls.department)}</div>
          <div><strong>Category:</strong> ${escapeHtml(cls.category)}</div>
          <div class="mt-12">
            <span class="badge badge-info">Confidence: ${Math.round(cls.confidence * 100)}%</span>
            <span class="badge badge-neutral">Lang: ${escapeHtml(cls.language)}</span>
          </div>
          <div class="muted-text mt-12">${escapeHtml(cls.explanation)}</div>
        </div>

        <div class="brief-subcard">
          <h4>Step 3 · Nearest Duplicate / Systemic Matches</h4>
          ${
            dups.length
              ? dups
                  .map(
                    (d) => `
              <div style="margin-bottom:8px;padding-bottom:6px;border-bottom:1px solid #e2e8f0">
                <strong>${escapeHtml(d.id)}</strong> · ${Math.round(d.similarity * 100)}% (${escapeHtml(d.matchType)})<br>
                <span class="muted-text">${escapeHtml(d.district)} / ${escapeHtml(d.ward)}</span>
              </div>`
                  )
                  .join("")
              : `<span class="muted-text">No close duplicates found.</span>`
          }
        </div>
      </div>
    `;
  }

  function setupIntakeControls() {
    populateIntakeWards();
    document.getElementById("intake-district").addEventListener("change", populateIntakeWards);

    document.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = PRESETS[btn.getAttribute("data-preset")];
        if (!p) return;
        document.getElementById("intake-district").value = p.district;
        populateIntakeWards();
        document.getElementById("intake-ward").value = p.ward;
        document.getElementById("intake-text").value = p.text;
        runIntakeAnalysis();
      });
    });

    // Consented Speech-to-Text Gate
    const consentBox = document.getElementById("stt-consent-checkbox");
    const micBtn = document.getElementById("btn-mic-stt");
    const simBtn = document.getElementById("btn-sim-stt");
    const sttStatus = document.getElementById("stt-status-text");

    consentBox.addEventListener("change", () => {
      const consented = consentBox.checked;
      micBtn.disabled = !consented;
      simBtn.disabled = !consented;
      sttStatus.textContent = consented
        ? "Consent verified — STT ready (audio never persisted)"
        : "Consent checkbox required to enable STT";
      if (consented) {
        if (STATE.backendConnected) {
          fetch("/api/stt-consent", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
              if (d?.audit) {
                STATE.auditLog.unshift(d.audit);
                renderAuditTable();
                document.getElementById("banner-audit-count").textContent = `Audit Events: ${STATE.auditLog.length}`;
              }
            })
            .catch(() => {});
        } else {
          logAudit("STT_CONSENT_GRANTED", "Citizen Intake Desk", "Zero Audio Stored", "Explicit consent recorded for Hindi/English speech-to-text.");
        }
      }
    });

    simBtn.addEventListener("click", () => {
      if (!consentBox.checked) return;
      document.getElementById("intake-district").value = "Bhopal";
      populateIntakeWards();
      document.getElementById("intake-ward").value = "Kolar Ward 82";
      document.getElementById("intake-text").value =
        "हैलो 181 हेल्पलाइन, कोलार वार्ड 82 में 3 दिन से पानी नहीं आ रहा, पिछली शिकायत बिना जांच के बंद कर दी। Caller: Mohan Lal, Mob: 9827098765";
      sttStatus.textContent = "Simulated 181 Hindi call transcribed (consented)";
      runIntakeAnalysis();
    });

    micBtn.addEventListener("click", () => {
      if (!consentBox.checked) return;
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec) {
        sttStatus.textContent = "Browser Web Speech API unavailable here — use 'Simulate 181 Call Audio Transcript'.";
        return;
      }
      const rec = new SpeechRec();
      rec.lang = "hi-IN";
      rec.interimResults = false;
      sttStatus.textContent = "Listening (hi-IN)... speak now";
      rec.onresult = (evt) => {
        const transcript = evt.results?.[0]?.[0]?.transcript || "";
        document.getElementById("intake-text").value = transcript;
        sttStatus.textContent = "Voice transcribed with consent";
        runIntakeAnalysis();
      };
      rec.onerror = (evt) => {
        sttStatus.textContent = `Mic error (${evt.error}) — try Simulate 181 Call Audio button.`;
      };
      rec.start();
    });

    document.getElementById("btn-analyze-intake").addEventListener("click", runIntakeAnalysis);

    document.getElementById("btn-inject-ticket").addEventListener("click", async () => {
      runIntakeAnalysis();
      const analysis = STATE.lastIntakeAnalysis;
      if (!analysis) return;

      const consented = document.getElementById("stt-consent-checkbox").checked;
      if (STATE.backendConnected) {
        try {
          const res = await fetch("/api/grievances", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: analysis.rawText,
              district: analysis.district,
              ward: analysis.ward,
              stt_consented: consented
            })
          });
          if (res.ok) {
            const payload = await res.json();
            STATE.tickets.unshift(payload.ticket);
            if (payload.audit) STATE.auditLog.unshift(payload.audit);
            renderAll();
            alert(`Safe de-identified ticket ${payload.ticket.id} persisted to SQLite (${payload.ticket.true_cluster_id})!`);
            return;
          }
        } catch (_err) {
          // Fallback to local state
        }
      }

      const newId = `CM181-2026-${1200 + STATE.tickets.length}`;
      const newTicket = {
        id: newId,
        created_at: nowTimestamp().slice(0, 16),
        week: 10,
        district: analysis.district,
        ward: analysis.ward,
        language: analysis.cls.language,
        channel: consented ? "181 Voice (Consented STT)" : "Live Sandbox Intake",
        stt_consented: consented,
        raw_text: analysis.pii.redactedText, // Store ONLY redacted text
        true_department: analysis.cls.department,
        true_category: analysis.cls.category,
        true_cluster_id: analysis.cls.clusterId === "RC-GEN-00" ? "RC-PHE-01" : analysis.cls.clusterId,
        status: analysis.dups.length > 0 ? "Reopened" : "In Progress",
        reopen_count: analysis.dups.length > 0 ? 1 : 0,
        is_repeat: analysis.dups.length > 0,
        parent_ticket_id: analysis.dups[0]?.id || null,
        resolution_note: "Queued via SamadhanSetu live intake",
        resolution_hours: 1,
        field_artifact_verified: false,
        cosmetic_closure_flag: false
      };

      STATE.tickets.unshift(newTicket);
      logAudit(
        "TICKET_INGESTED",
        "Live Intake Guardrail",
        `${analysis.pii.piiCount} PII token(s) redacted`,
        `Ingested ${newId} into ${newTicket.true_cluster_id} (${newTicket.district} · ${newTicket.ward}).`
      );
      renderAll();
      alert(`Safe de-identified ticket ${newId} added to ${newTicket.true_cluster_id}!`);
    });

    // Load default preset on startup for immediate demo readiness
    document.getElementById("intake-text").value = PRESETS.hi_water.text;
    runIntakeAnalysis();
  }

  // ---------------- TAB 5: PILOT METRICS & AUDIT LOG ----------------
  function renderPilotChart() {
    const weeks = DATA.pilot_weeks;
    const w = 620;
    const h = 230;
    const padL = 42;
    const padR = 20;
    const padT = 22;
    const padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const xAt = (i) => padL + (i / (weeks.length - 1)) * plotW;
    const yAt = (val) => padT + plotH - (val / 100) * plotH;

    const repeatPts = weeks.map((d, i) => `${xAt(i).toFixed(1)},${yAt(d.repeat_rate).toFixed(1)}`).join(" ");
    const closurePts = weeks.map((d, i) => `${xAt(i).toFixed(1)},${yAt(d.action_closure).toFixed(1)}`).join(" ");

    document.getElementById("pilot-chart-container").innerHTML = `
      <svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="10-Week Pilot Trajectory Chart">
        <!-- Phase background bands -->
        <rect x="${padL}" y="${padT}" width="${plotW * 0.35}" height="${plotH}" fill="#f1f5f9" />
        <rect x="${padL + plotW * 0.35}" y="${padT}" width="${plotW * 0.32}" height="${plotH}" fill="#eff6ff" />
        <rect x="${padL + plotW * 0.67}" y="${padT}" width="${plotW * 0.33}" height="${plotH}" fill="#f0fdf4" />
        <text x="${padL + 8}" y="${padT + 14}" font-size="10" fill="#475569" font-weight="700">Baseline (W1–W4)</text>
        <text x="${padL + plotW * 0.37}" y="${padT + 14}" font-size="10" fill="#1e3a8a" font-weight="700">Shadow AI (W5–W7)</text>
        <text x="${padL + plotW * 0.69}" y="${padT + 14}" font-size="10" fill="#15803d" font-weight="700">Live Pilot (W8–W10)</text>

        ${[0, 25, 50, 75, 100]
          .map(
            (tick) => `
          <line x1="${padL}" y1="${yAt(tick)}" x2="${w - padR}" y2="${yAt(tick)}" stroke="#e2e8f0" stroke-dasharray="3 3" />
          <text x="${padL - 6}" y="${yAt(tick) + 4}" text-anchor="end" font-size="10" fill="#64748b">${tick}%</text>`
          )
          .join("")}

        <polyline fill="none" stroke="#dc2626" stroke-width="3" points="${repeatPts}" />
        <polyline fill="none" stroke="#16a34a" stroke-width="3" points="${closurePts}" />

        ${weeks
          .map(
            (d, i) => `
          <circle cx="${xAt(i)}" cy="${yAt(d.repeat_rate)}" r="4" fill="#dc2626" />
          <circle cx="${xAt(i)}" cy="${yAt(d.action_closure)}" r="4" fill="#16a34a" />
          <text x="${xAt(i)}" y="${h - 10}" text-anchor="middle" font-size="10.5" fill="#334155" font-weight="600">${escapeHtml(d.week)}</text>`
          )
          .join("")}
      </svg>
      <div class="map-legend">
        <span><i class="legend-dot high"></i> Repeat Complaint Rate (38.4% &rarr; 17.8%)</span>
        <span><i class="legend-dot low"></i> Preventive Action Closure Rate (41% &rarr; 88%)</span>
      </div>
    `;
  }

  function renderF1Table() {
    const rep = STATE.f1Report;
    if (!rep) return;
    document.getElementById("macro-f1-badge").textContent = `Macro F1: ${rep.macroF1.toFixed(3)} · Acc: ${(rep.accuracy * 100).toFixed(1)}%`;

    const rows = Object.entries(rep.perClass)
      .sort((a, b) => b[1].support - a[1].support)
      .map(
        ([cls, m]) => `
      <tr>
        <td><strong>${escapeHtml(cls)}</strong></td>
        <td>${m.support}</td>
        <td>${m.precision.toFixed(2)}</td>
        <td>${m.recall.toFixed(2)}</td>
        <td><strong>${m.f1.toFixed(2)}</strong></td>
      </tr>`
      )
      .join("");

    document.getElementById("f1-table-container").innerHTML = `
      <table class="data-table">
        <thead>
          <tr><th>Cluster ID</th><th>Support</th><th>Precision</th><th>Recall</th><th>F1</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  }

  const UNSEEN_PARAPHRASES = [
    { expected: "RC-PHE-01", lang: "hinglish", text: "Mohalla me tap water bilkul nahi aa raha 3 din se, borewell motor kharab hai." },
    { expected: "RC-PHE-06", lang: "hi", text: "पीने के नलों में गंदा और बदबूदार पानी आ रहा है, गंदगी मिली हुई है।" },
    { expected: "RC-ENE-02", lang: "hinglish", text: "Raat me baar-baar bijli trip ho rahi hai, voltage kam hone se equipment jal rahe." },
    { expected: "RC-ENE-08", lang: "en", text: "Received an inflated electricity bill with wrong meter reading and average surcharge." },
    { expected: "RC-FCS-03", lang: "hi", text: "राशनकार्ड पर खाद्यान्न नहीं मिला, बायोमेट्रिक अंगूठा मशीन काम नहीं कर रही।" },
    { expected: "RC-UAD-04", lang: "hinglish", text: "Gali ka sewer chamber jaam hai, naale ki safai mahino se nahi hui." },
    { expected: "RC-UAD-07", lang: "hi", text: "सड़क पर खंभा लाइट बंद है, रात में पूरा अँधेरा रहता है।" },
    { expected: "RC-REV-05", lang: "hinglish", text: "Tehsil me khasre ka sudhar aur registry namantaran patwari ke paas pending hai." }
  ];

  function renderUnseenBenchmark() {
    const panel = document.getElementById("unseen-benchmark-panel");
    const badge = document.getElementById("unseen-f1-badge");
    if (!panel || !badge) return;

    let correct = 0;
    const rows = UNSEEN_PARAPHRASES.map((sample) => {
      const pred = NLP.classifyGrievance(sample.text);
      const ok = pred.clusterId === sample.expected;
      if (ok) correct++;
      return `
        <tr>
          <td><code>${escapeHtml(sample.lang)}</code></td>
          <td>${escapeHtml(sample.text)}</td>
          <td><strong>${escapeHtml(sample.expected)}</strong></td>
          <td>${escapeHtml(pred.clusterId)} (${Math.round(pred.confidence * 100)}%)</td>
          <td><span class="badge ${ok ? "badge-success" : "badge-danger"}">${ok ? "PASS" : "MISS"}</span></td>
        </tr>`;
    }).join("");

    const pct = Math.round((correct / UNSEEN_PARAPHRASES.length) * 100);
    badge.textContent = `Unseen Score: ${correct}/${UNSEEN_PARAPHRASES.length} (${pct}%)`;
    panel.innerHTML = `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>Lang</th><th>Unseen Paraphrase / Synonym Input</th><th>Expected</th><th>Predicted</th><th>Match</th></tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  function renderAuditTable() {
    const tbody = document.querySelector("#audit-log-table tbody");
    const filterVal = document.getElementById("audit-filter-type")?.value || "ALL";
    const rows = filterVal === "ALL"
      ? STATE.auditLog
      : STATE.auditLog.filter((a) => a.eventType === filterVal);

    tbody.innerHTML = rows.length
      ? rows
          .map(
            (a) => `
          <tr>
            <td><code>${escapeHtml(a.ts)}</code></td>
            <td><span class="badge badge-info">${escapeHtml(a.eventType)}</span></td>
            <td>${escapeHtml(a.actor)}</td>
            <td><span class="badge badge-success">${escapeHtml(a.piiStatus)}</span></td>
            <td>${escapeHtml(a.details)}</td>
          </tr>`
          )
          .join("")
      : `<tr><td colspan="5" class="muted-text">No audit events match filter <code>${escapeHtml(filterVal)}</code>.</td></tr>`;
  }

  function parseCSV(text) {
    const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n").filter((l) => l.trim());
    if (lines.length < 2) return [];
    const splitRow = (line) => {
      const cells = [];
      let cur = "";
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === "," && !inQuotes) {
          cells.push(cur.trim());
          cur = "";
        } else {
          cur += ch;
        }
      }
      cells.push(cur.trim());
      return cells;
    };
    const headers = splitRow(lines[0]);
    return lines.slice(1).map((ln) => {
      const vals = splitRow(ln);
      const obj = {};
      headers.forEach((h, idx) => {
        obj[h] = vals[idx] ?? "";
      });
      return obj;
    });
  }

  // ---------------- NAVIGATION & GENAI MODAL ----------------
  function switchTab(tabId) {
    document.querySelectorAll(".tab-btn").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-tab") === tabId);
    });
    document.querySelectorAll(".tab-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `tab-${tabId}`);
    });
  }

  function updateGenAIStatusUI() {
    const dot = document.getElementById("genai-status-dot");
    const lbl = document.getElementById("genai-mode-label");
    if (STATE.geminiApiKey || STATE.serverGeminiConfigured) {
      dot.className = "status-dot gemini";
      lbl.textContent = STATE.serverGeminiConfigured && !STATE.geminiApiKey
        ? "Gemini 2.5 Flash (Server Env)"
        : "Gemini 2.5 Flash Connected";
    } else {
      dot.className = "status-dot local";
      lbl.textContent = "Built-in + Optional Gemini";
    }
    const modeText = document.getElementById("backend-mode-text");
    if (modeText) {
      modeText.textContent = STATE.backendConnected
        ? `Python + SQLite API · ${STATE.tickets.length} Grievances`
        : `Static Client Mode · ${STATE.tickets.length} Grievances`;
    }
  }

  async function hydrateFromBackend() {
    if (window.location.protocol === "file:") return;
    try {
      const healthRes = await fetch("/api/health");
      if (!healthRes.ok) return;
      const health = await healthRes.json();
      STATE.backendConnected = health.status === "ok";
      STATE.serverGeminiConfigured = Boolean(health.geminiConfigured);

      const ovRes = await fetch("/api/overview");
      if (!ovRes.ok) return;
      const ov = await ovRes.json();
      if (Array.isArray(ov.grievances)) STATE.tickets = ov.grievances;
      if (ov.feedbackByCluster) STATE.feedbackByCluster = ov.feedbackByCluster;
      if (Array.isArray(ov.auditLog)) STATE.auditLog = ov.auditLog;
    } catch (_err) {
      STATE.backendConnected = false;
    }
  }

  function init() {
    // Populate Department filter
    const deptSel = document.getElementById("filter-department");
    const depts = Array.from(new Set(DATA.clusters.map((c) => c.department)));
    depts.forEach((d) => {
      const opt = document.createElement("option");
      opt.value = d;
      opt.textContent = d;
      deptSel.appendChild(opt);
    });

    document.getElementById("filter-district").addEventListener("change", (e) => {
      STATE.filterDistrict = e.target.value;
      renderAll();
    });
    deptSel.addEventListener("change", (e) => {
      STATE.filterDepartment = e.target.value;
      renderAll();
    });
    document.getElementById("btn-reset-filters").addEventListener("click", () => {
      STATE.filterDistrict = "ALL";
      STATE.filterDepartment = "ALL";
      STATE.selectedGeoDistrict = "ALL";
      document.getElementById("filter-district").value = "ALL";
      deptSel.value = "ALL";
      renderAll();
    });

    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tab")));
    });

    // GenAI Modal
    const modal = document.getElementById("genai-modal");
    const keyInput = document.getElementById("gemini-key-input");
    document.getElementById("btn-genai-settings").addEventListener("click", () => {
      keyInput.value = STATE.geminiApiKey;
      modal.classList.remove("hidden");
    });
    document.getElementById("btn-close-modal").addEventListener("click", () => modal.classList.add("hidden"));
    document.getElementById("btn-clear-gemini-key").addEventListener("click", () => {
      STATE.geminiApiKey = "";
      sessionStorage.removeItem("samadhan_gemini_key");
      keyInput.value = "";
      modal.classList.add("hidden");
      updateGenAIStatusUI();
      logAudit("GENAI_ENGINE_CHANGED", "System Config", "Verified Redacted", "Switched to Built-in Causal Synthesis Engine.");
    });
    document.getElementById("btn-save-gemini-key").addEventListener("click", () => {
      STATE.geminiApiKey = keyInput.value.trim();
      if (STATE.geminiApiKey) {
        sessionStorage.setItem("samadhan_gemini_key", STATE.geminiApiKey);
        logAudit("GENAI_ENGINE_CHANGED", "System Config", "Verified Redacted", "Configured live Gemini 2.5 Flash synthesis (session-only key).");
      } else {
        sessionStorage.removeItem("samadhan_gemini_key");
      }
      modal.classList.add("hidden");
      updateGenAIStatusUI();
      renderClusterExplorer();
    });

    // Audit Filter & Export Audit Log
    document.getElementById("audit-filter-type")?.addEventListener("change", renderAuditTable);
    document.getElementById("btn-export-audit").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(STATE.auditLog, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "samadhansetu_audit_log.json";
      a.click();
      URL.revokeObjectURL(url);
    });

    // CSV / JSON Dataset Upload
    document.getElementById("import-dataset-input")?.addEventListener("change", async (evt) => {
      const file = evt.target.files?.[0];
      if (!file) return;
      const content = await file.text();
      let records = [];
      try {
        if (file.name.toLowerCase().endsWith(".json")) {
          const parsed = JSON.parse(content);
          records = Array.isArray(parsed) ? parsed : (parsed.grievances || []);
        } else {
          records = parseCSV(content);
        }
      } catch (err) {
        alert(`Could not parse ${file.name}: ${err.message}`);
        evt.target.value = "";
        return;
      }
      if (!records.length) {
        alert("No valid rows found in file (expected CSV headers or JSON array with raw_text/text).");
        evt.target.value = "";
        return;
      }

      if (STATE.backendConnected) {
        const res = await fetch("/api/dataset/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ records })
        });
        if (res.ok) {
          const out = await res.json();
          await hydrateFromBackend();
          renderAll();
          alert(`Imported ${out.importedCount} de-identified records into SQLite (${out.piiRedacted} PII tokens redacted).`);
          evt.target.value = "";
          return;
        }
      }

      // Static fallback import
      let imported = 0;
      let piiTotal = 0;
      records.slice(0, 200).forEach((item, idx) => {
        const rawText = (item.raw_text || item.text || "").trim();
        if (!rawText) return;
        const pii = NLP.redactPII(rawText);
        piiTotal += pii.piiCount;
        const cls = NLP.classifyGrievance(rawText);
        STATE.tickets.unshift({
          id: item.id || `CM181-IMP-${1500 + STATE.tickets.length + idx}`,
          created_at: item.created_at || nowTimestamp().slice(0, 16),
          week: Number(item.week || 10),
          district: item.district || "Bhopal",
          ward: item.ward || "Kolar Ward 80",
          language: item.language || cls.language,
          channel: item.channel || "Batch Import",
          stt_consented: true,
          raw_text: pii.redactedText,
          true_department: item.true_department || cls.department,
          true_category: item.true_category || cls.category,
          true_cluster_id: item.true_cluster_id || (cls.clusterId === "RC-GEN-00" ? "RC-PHE-01" : cls.clusterId),
          status: item.status || "In Progress",
          reopen_count: Number(item.reopen_count || 0),
          is_repeat: String(item.is_repeat || "").toLowerCase() === "true" || Number(item.reopen_count || 0) > 0,
          resolution_note: item.resolution_note || "Imported with PII redaction",
          resolution_hours: Number(item.resolution_hours || 12),
          field_artifact_verified: String(item.field_artifact_verified || "").toLowerCase() === "true",
          cosmetic_closure_flag: String(item.cosmetic_closure_flag || "").toLowerCase() === "true"
        });
        imported++;
      });
      logAudit("DATASET_IMPORTED", "Client Batch Guardrail", `${piiTotal} PII token(s) redacted`, `Imported ${imported} rows from ${file.name}.`);
      renderAll();
      alert(`Imported ${imported} de-identified records (${piiTotal} PII tokens masked).`);
      evt.target.value = "";
    });

    // Reset Demo Data
    document.getElementById("btn-reset-demo")?.addEventListener("click", async () => {
      if (STATE.backendConnected) {
        await fetch("/api/dataset/reset", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
        await hydrateFromBackend();
      } else {
        STATE.tickets = [...DATA.grievances];
      }
      STATE.briefCache = {};
      renderAll();
    });

    setupIntakeControls();
    renderAll();
    hydrateFromBackend().then(() => {
      renderAll();
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
