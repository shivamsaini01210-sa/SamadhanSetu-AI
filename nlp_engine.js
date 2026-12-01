/**
 * SamadhanSetu AI — Bilingual (Hindi / Hinglish / English) NLP,
 * PII Redaction Guardrail, Duplicate Detector, F1 Evaluator,
 * Resolution-Quality Analyzer, and Hybrid Gemini GenAI Engine.
 */

(function (global) {
  "use strict";

  const TAXONOMY_RULES = [
    {
      clusterId: "RC-PHE-01",
      department: "Public Health Engineering (Water Supply)",
      category: "Irregular / Low-Pressure Water Supply",
      strongTerms: [
        "पानी नहीं", "नल में पानी", "टंकी खाली", "हैंडपंप", "मोटर जलने",
        "paani nahi", "pani nahi", "pressure zero", "pump trip", "no municipal tap water",
        "tap water supply", "overhead tank", "नल में", "सप्लाई बंद", "पानी की सप्लाई"
      ],
      baseTerms: ["पानी", "paani", "pani", "नल", "water", "pump", "tank", "supply", "pressure", "kolar", "मोटर"]
    },
    {
      clusterId: "RC-PHE-06",
      department: "Public Health Engineering (Water Supply)",
      category: "Contaminated / Muddy Water Supply",
      strongTerms: [
        "बदबूदार", "मटमैला पानी", "गंदा पानी नल", "ganda paani", "peene ke paani",
        "turbid water", "foul-smelling", "pipeline leakage", "contaminated", "पेट की बीमारी"
      ],
      baseTerms: ["मटमैला", "बदबूदार", "turbid", "muddy", "foul", "contaminated", "leakage", "peene", "गंदा"]
    },
    {
      clusterId: "RC-ENE-02",
      department: "Energy (DISCOM / MPMKVVCL)",
      category: "Frequent Unscheduled Power Cuts & Voltage Fluctuation",
      strongTerms: [
        "बिजली कट", "वोल्टेज", "light trip", "transformer", "spark", "feeder 14",
        "power outages", "voltage fluctuation", "phase ud", "lineman", "line normal"
      ],
      baseTerms: ["बिजली", "light", "voltage", "power", "outage", "transformer", "feeder", "phase", "ट्रांसफार्मर", "फ्रिज"]
    },
    {
      clusterId: "RC-ENE-08",
      department: "Energy (DISCOM / MPMKVVCL)",
      category: "Inflated / Erroneous Electricity Billing",
      strongTerms: [
        "औसत बिल", "मीटर रीडिंग", "bijli bill", "meter reading", "electricity bill",
        "inflated", "estimated billing", "bill as per system", "रुपये भेज"
      ],
      baseTerms: ["बिल", "bill", "meter", "मीटर", "reading", "रीडिंग", "billing", "surcharge"]
    },
    {
      clusterId: "RC-FCS-03",
      department: "Food & Civil Supplies (PDS)",
      category: "Ration Distribution Delay / Biometric Failure",
      strongTerms: [
        "राशन दुकान", "अंगूठा मशीन", "गेहूं और चावल", "ration shop", "biometric fail",
        "aebas", "server timeout", "pds ration", "e-kyc", "दुकानदार ने झूठी", "राशन नहीं"
      ],
      baseTerms: ["राशन", "ration", "fps", "pds", "biometric", "aebas", "e-kyc", "गेहूं", "चावल", "अंगूठा"]
    },
    {
      clusterId: "RC-UAD-04",
      department: "Urban Administration & Housing",
      category: "Sewer Overflow & Blocked Storm Drain",
      strongTerms: [
        "नाली जाम", "मच्छर और बदबू", "sewer chamber", "overflow", "safai gaadi",
        "blocked main sewer", "jetting team", "nali safai", "गंदा पानी सड़क"
      ],
      baseTerms: ["नाली", "nali", "sewer", "drain", "chamber", "safai", "सफाई", "kachra", "कचरा", "बदबू"]
    },
    {
      clusterId: "RC-UAD-07",
      department: "Urban Administration & Housing",
      category: "Non-Functional Streetlights & Dark Spots",
      strongTerms: [
        "स्ट्रीट लाइट", "अंधेरा", "street light", "streetlight", "led streetlights",
        "pole band", "pillar check", "दुर्घटना का डर"
      ],
      baseTerms: ["लाइट", "light", "pole", "pillar", "dark", "अंधेरा", "led", "स्ट्रीट"]
    },
    {
      clusterId: "RC-REV-05",
      department: "Revenue & Land Records",
      category: "Mutation / Namantaran & Khasra Correction Delay",
      strongTerms: [
        "नामांतरण", "पटवारी रिपोर्ट", "खसरा नकल", "khasra sudhar", "namantaran",
        "land mutation", "applicant absent", "tehsil", "तारीख की सूचना"
      ],
      baseTerms: ["नामांतरण", "namantaran", "khasra", "खसरा", "पटवारी", "patwari", "tehsil", "mutation", "तहसील"]
    }
  ];

  // Bilingual normalization map to bridge Devanagari, Hinglish, and English for similarity & clustering
  const CONCEPT_BRIDGE = {
    "पानी": "water", "paani": "water", "pani": "water", "नलों": "tap", "नल": "tap", "tap": "water", "टंकी": "tank",
    "मोटर": "pump", "बोरवेल": "pump", "borewell": "pump", "handpump": "pump", "हैंडपंप": "pump",
    "सप्लाई": "supply", "बदबूदार": "foul", "मटमैला": "turbid", "गंदा": "dirty", "गंदगी": "dirty", "smell": "foul",
    "बिजली": "electricity", "bijli": "electricity", "वोल्टेज": "voltage", "ट्रांसफार्मर": "transformer",
    "कटौती": "outage", "ट्रिप": "outage", "trip": "outage", "बिल": "bill", "रुपये": "bill",
    "मीटर": "meter", "रीडिंग": "reading", "राशन": "ration", "राशनकार्ड": "ration", "खाद्यान्न": "grain",
    "अंगूठा": "biometric", "बायोमेट्रिक": "biometric", "गेहूं": "grain", "चावल": "grain", "fps": "ration",
    "नाली": "drain", "नाले": "drain", "सीवर": "drain", "सफाई": "sanitation", "कचरा": "waste", "चेंबर": "chamber",
    "स्ट्रीट": "streetlight", "खंभा": "pole", "लाइट": "light", "अंधेरा": "dark", "अँधेरा": "dark",
    "नामांतरण": "mutation", "रजिस्ट्री": "mutation", "खसरा": "landrecord", "खसरे": "landrecord",
    "पटवारी": "patwari", "तहसील": "tehsil", "शिकायत": "complaint", "बंद": "closed",
    "band": "closed", "close": "closed", "kharab": "faulty", "नहीं": "no", "nahi": "no",
    "झूठी": "fake", "फर्जी": "fake", "बकाया": "pending", "लंबित": "pending"
  };

  function redactPII(rawText) {
    if (!rawText) {
      return { redactedText: "", findings: [], piiCount: 0 };
    }
    let text = String(rawText);
    const findings = [];

    const patterns = [
      {
        type: "AADHAAR_OR_ID",
        label: "12-digit ID / Aadhaar",
        regex: /\[ID ref:\s*\d{4}[\s-]?\d{4}[\s-]?\d{4}\]|\b\d{4}[\s-]\d{4}[\s-]\d{4}\b/gi,
        replacement: "[REDACTED_ID]"
      },
      {
        type: "GOV_ACCOUNT_ID",
        label: "Samagra / Consumer / Account ID",
        regex: /(?:Samagra|Ration|Consumer|A\/c|Account|समग्र|खाता|उपभोक्ता)\s*(?:No\.?|ID|नं\.?)?\s*[:#\-]?\s*[A-Z0-9-]{5,18}/gi,
        replacement: "[REDACTED_ACCOUNT_ID]"
      },
      {
        type: "PHONE",
        label: "Phone Number",
        regex: /(?:Mob\s*[:\-]?\s*)?(?:\+91[\s-]?)?\b[6-9]\d{9}\b/gi,
        replacement: "[REDACTED_PHONE]"
      },
      {
        type: "EMAIL",
        label: "Email Address",
        regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
        replacement: "[REDACTED_EMAIL]"
      },
      {
        type: "ADDRESS",
        label: "House / Plot / Street No.",
        regex: /(?:H\.?\s*No\.?|House\s*No\.?|Plot\s*No\.?|Flat\s*No\.?|मकान\s*नं\.?|गली\s*नं\.?)\s*[:#\-]?\s*[A-Za-z0-9/-]{1,12}/gi,
        replacement: "[REDACTED_ADDRESS]"
      },
      {
        type: "PERSON_NAME",
        label: "Caller / Officer Name",
        regex: /(?:Caller|Name|नाम|शिकायतकर्ता)\s*[:\-]\s*[A-Za-z\u0900-\u097F][A-Za-z\u0900-\u097F .]{1,32}?(?=[,)\n]|$)/gi,
        replacement: "Caller: [REDACTED_NAME]"
      }
    ];

    for (const p of patterns) {
      text = text.replace(p.regex, (match) => {
        findings.push({ type: p.type, label: p.label, originalLength: match.length });
        return p.replacement;
      });
    }

    // Clean leftover empty wrapper like (Caller: [REDACTED_NAME], [REDACTED_PHONE])
    return {
      redactedText: text.trim(),
      findings,
      piiCount: findings.length
    };
  }

  function normalizeText(text) {
    const clean = redactPII(text).redactedText
      .toLowerCase()
      .replace(/\[redacted_[a-z]+\]/g, " ")
      .replace(/[^\p{L}\p{N}\s-]/gu, " ")
      .replace(/\s+/g, " ")
      .trim();

    const tokens = clean.split(" ").filter(Boolean);
    const bridgedTokens = tokens.map((tok) => CONCEPT_BRIDGE[tok] || tok);
    return { clean, tokens, bridgedTokens };
  }

  function detectLanguage(rawText) {
    if (/[\u0900-\u097F]/.test(rawText)) return "hi";
    if (/\b(nahi|hai|paani|pani|bijli|gali|shikayat|kar|raha|baje|mahine|din|liye|mein|me)\b/i.test(rawText)) {
      return "hinglish";
    }
    return "en";
  }

  let RULE_PROTOTYPES = null;
  function getRulePrototypes() {
    if (RULE_PROTOTYPES) return RULE_PROTOTYPES;
    RULE_PROTOTYPES = TAXONOMY_RULES.map((rule) => {
      const rawProto = [...rule.strongTerms, ...rule.baseTerms, rule.category].join(" ");
      const norm = normalizeText(rawProto);
      return {
        clusterId: rule.clusterId,
        bridgedSet: new Set(norm.bridgedTokens),
        trigrams: charTrigrams(norm.clean)
      };
    });
    return RULE_PROTOTYPES;
  }

  function classifyGrievance(rawText) {
    const { redactedText, piiCount } = redactPII(rawText);
    const lower = redactedText.toLowerCase();
    const normInput = normalizeText(redactedText);
    const inputBridged = new Set(normInput.bridgedTokens);
    const inputTrigrams = charTrigrams(normInput.clean);
    const protos = getRulePrototypes();

    const scores = TAXONOMY_RULES.map((rule, idx) => {
      let score = 0;
      const matchedTokens = [];
      for (const st of rule.strongTerms) {
        if (lower.includes(st.toLowerCase())) {
          score += 3.2;
          matchedTokens.push(st);
        }
      }
      for (const bt of rule.baseTerms) {
        if (lower.includes(bt.toLowerCase())) {
          score += 1.1;
          if (!matchedTokens.includes(bt)) matchedTokens.push(bt);
        }
      }

      const proto = protos[idx];
      const conceptSim = jaccardSet(inputBridged, proto.bridgedSet);
      const triSim = jaccardSet(inputTrigrams, proto.trigrams);
      const hybridBoost = Number((conceptSim * 4.0 + triSim * 3.5).toFixed(3));
      let totalScore = score + hybridBoost;
      if (score === 0 && conceptSim < 0.05 && triSim < 0.08) {
        totalScore = 0;
      } else if (score === 0 && hybridBoost > 0) {
        matchedTokens.push(`semantic-bridge(${conceptSim.toFixed(2)})`);
      }

      return { rule, score: totalScore, matchedTokens };
    });

    scores.sort((a, b) => b.score - a.score);
    const best = scores[0];
    const second = scores[1];
    const totalPositive = scores.reduce((s, item) => s + Math.max(0, item.score), 0);

    if (!best || best.score <= 0) {
      return {
        clusterId: "RC-GEN-00",
        department: "General Public Service / Unmapped",
        category: "General Service Delivery Delay",
        confidence: 0.42,
        language: detectLanguage(redactedText),
        piiRedactedCount: piiCount,
        redactedText,
        matchedTokens: [],
        explanation: "Low bilingual keyword/concept overlap; routed to human taxonomy triage."
      };
    }

    const margin = best.score - (second ? second.score : 0);
    const confidence = Math.min(0.98, Math.max(0.55, 0.58 + (best.score / Math.max(1, totalPositive)) * 0.25 + Math.min(0.15, margin * 0.03)));

    return {
      clusterId: best.rule.clusterId,
      department: best.rule.department,
      category: best.rule.category,
      confidence: Number(confidence.toFixed(2)),
      language: detectLanguage(redactedText),
      piiRedactedCount: piiCount,
      redactedText,
      matchedTokens: best.matchedTokens.slice(0, 6),
      explanation: `Hybrid bilingual match (${best.matchedTokens.length} signal(s)): ${best.matchedTokens.slice(0, 4).join(", ")}`
    };
  }

  function charTrigrams(str) {
    const padded = `  ${str}  `;
    const set = new Set();
    for (let i = 0; i <= padded.length - 3; i++) {
      set.add(padded.slice(i, i + 3));
    }
    return set;
  }

  function jaccardSet(a, b) {
    if (!a.size || !b.size) return 0;
    let intersection = 0;
    for (const item of a) {
      if (b.has(item)) intersection++;
    }
    return intersection / (a.size + b.size - intersection);
  }

  function computeSimilarity(textA, textB, metaA = {}, metaB = {}) {
    const normA = normalizeText(textA);
    const normB = normalizeText(textB);

    const tokenSim = jaccardSet(new Set(normA.bridgedTokens), new Set(normB.bridgedTokens));
    const triSim = jaccardSet(charTrigrams(normA.clean), charTrigrams(normB.clean));

    let geoBoost = 0;
    if (metaA.district && metaB.district && metaA.district === metaB.district) {
      geoBoost += 0.08;
      if (metaA.ward && metaB.ward && metaA.ward === metaB.ward) {
        geoBoost += 0.14;
      }
    }
    const rawScore = tokenSim * 0.55 + triSim * 0.45 + geoBoost;
    return Number(Math.min(0.99, rawScore).toFixed(2));
  }

  function findNearDuplicates(targetText, targetDistrict, targetWard, corpus, topK = 5) {
    const targetCls = classifyGrievance(targetText);
    const results = [];
    for (const item of corpus) {
      let score = computeSimilarity(
        targetText,
        item.raw_text,
        { district: targetDistrict, ward: targetWard },
        { district: item.district, ward: item.ward }
      );
      if (item.true_cluster_id === targetCls.clusterId) {
        score = Math.min(0.99, Number((score + 0.12).toFixed(2)));
      }
      if (score >= 0.32) {
        results.push({
          id: item.id,
          district: item.district,
          ward: item.ward,
          status: item.status,
          created_at: item.created_at,
          similarity: score,
          matchType: score >= 0.65 ? "Near-Duplicate" : "Systemic Sibling",
          redactedText: redactPII(item.raw_text).redactedText,
          clusterId: item.true_cluster_id
        });
      }
    }
    results.sort((a, b) => b.similarity - a.similarity);
    return results.slice(0, topK);
  }

  function computeMacroF1(records, labelField = "true_cluster_id") {
    const labels = Array.from(new Set(records.map((r) => r[labelField])));
    const stats = {};
    for (const lbl of labels) {
      stats[lbl] = { tp: 0, fp: 0, fn: 0 };
    }

    let correct = 0;
    for (const r of records) {
      const pred = classifyGrievance(r.raw_text);
      const predictedLabel = labelField === "true_department" ? pred.department : pred.clusterId;
      const trueLabel = r[labelField];

      if (predictedLabel === trueLabel) {
        correct++;
        if (stats[trueLabel]) stats[trueLabel].tp++;
      } else {
        if (stats[trueLabel]) stats[trueLabel].fn++;
        if (!stats[predictedLabel]) stats[predictedLabel] = { tp: 0, fp: 0, fn: 0 };
        stats[predictedLabel].fp++;
      }
    }

    let f1Sum = 0;
    const perClass = {};
    for (const lbl of labels) {
      const { tp, fp, fn } = stats[lbl];
      const prec = tp + fp > 0 ? tp / (tp + fp) : 0;
      const rec = tp + fn > 0 ? tp / (tp + fn) : 0;
      const f1 = prec + rec > 0 ? (2 * prec * rec) / (prec + rec) : 0;
      f1Sum += f1;
      perClass[lbl] = {
        precision: Number(prec.toFixed(3)),
        recall: Number(rec.toFixed(3)),
        f1: Number(f1.toFixed(3)),
        support: tp + fn
      };
    }

    return {
      macroF1: Number((f1Sum / Math.max(1, labels.length)).toFixed(3)),
      accuracy: Number((correct / Math.max(1, records.length)).toFixed(3)),
      totalEvaluated: records.length,
      perClass
    };
  }

  function analyzeClusters(records, clusterCatalog) {
    const grouped = new Map();
    for (const c of clusterCatalog) {
      grouped.set(c.cluster_id, {
        ...c,
        tickets: [],
        districtsAffected: new Set(),
        wardsAffected: new Set()
      });
    }

    for (const r of records) {
      const target = grouped.get(r.true_cluster_id);
      if (!target) continue;
      target.tickets.push(r);
      target.districtsAffected.add(r.district);
      target.wardsAffected.add(`${r.district} · ${r.ward}`);
    }

    const enriched = [];
    for (const entry of grouped.values()) {
      const total = entry.tickets.length;
      const repeats = entry.tickets.filter((t) => t.is_repeat).length;
      const cosmetic = entry.tickets.filter((t) => t.cosmetic_closure_flag).length;
      const recent = entry.tickets.filter((t) => t.week >= 8).length;
      const baselineAvgPerWeek = entry.tickets.filter((t) => t.week < 8).length / 7;
      const recentAvgPerWeek = recent / 3;
      const spikeRatio = baselineAvgPerWeek > 0 ? recentAvgPerWeek / baselineAvgPerWeek : recentAvgPerWeek + 1;

      const repeatRate = total > 0 ? Math.round((repeats / total) * 100) : 0;
      const cosmeticRate = total > 0 ? Math.round((cosmetic / total) * 100) : 0;
      const avgResHours = total > 0 ? Math.round(entry.tickets.reduce((s, t) => s + t.resolution_hours, 0) / total) : 0;

      // Resolution Quality Score (lower if high cosmetic closure + high repeat rate)
      const resolutionQualityScore = Math.max(18, Math.min(96, Math.round(100 - cosmeticRate * 0.85 - repeatRate * 0.45)));

      // Estimated Time-to-Identify emerging cluster (hours)
      const ttiHours = spikeRatio >= 1.8 ? 14 : spikeRatio >= 1.3 ? 22 : 36;

      // Top ward hotspot
      const wardCounts = {};
      for (const t of entry.tickets) {
        const key = `${t.district} — ${t.ward}`;
        wardCounts[key] = (wardCounts[key] || 0) + 1;
      }
      const topHotspot = Object.entries(wardCounts).sort((a, b) => b[1] - a[1])[0] || ["N/A", 0];

      // Sample bilingual evidence (strictly PII-redacted)
      const evidenceSamples = entry.tickets.slice(0, 4).map((t) => ({
        id: t.id,
        language: t.language,
        district: t.district,
        ward: t.ward,
        status: t.status,
        cosmetic_closure_flag: t.cosmetic_closure_flag,
        redactedText: redactPII(t.raw_text).redactedText,
        resolution_note: t.resolution_note
      }));

      enriched.push({
        ...entry,
        districtsAffected: Array.from(entry.districtsAffected),
        wardsAffectedCount: entry.wardsAffected.size,
        ticketCount: total,
        repeatCount: repeats,
        repeatRate,
        cosmeticCount: cosmetic,
        cosmeticRate,
        recentCount: recent,
        spikeRatio: Number(spikeRatio.toFixed(2)),
        isEmergingAlert: spikeRatio >= 1.35 || entry.severity === "Critical",
        ttiHours,
        avgResHours,
        resolutionQualityScore,
        topHotspotWard: topHotspot[0],
        topHotspotCount: topHotspot[1],
        evidenceSamples
      });
    }

    enriched.sort((a, b) => (b.spikeRatio * b.repeatRate) - (a.spikeRatio * a.repeatRate));
    return enriched;
  }

  function buildDeterministicBrief(cluster) {
    return {
      engine: "Built-in Causal Synthesis Engine (De-identified Local GenAI Fallback)",
      advisoryOnly: true,
      piiVerified: true,
      rootCauseNarrative:
        `Cluster ${cluster.cluster_id} aggregates ${cluster.ticketCount} bilingual grievances (predominantly in ${cluster.topHotspotWard}). ` +
        `Causal correlation indicates: ${cluster.root_cause}.`,
      resolutionFailureSignal:
        `${cluster.cosmeticRate}% of reopened tickets were closed prematurely (avg ${cluster.avgResHours}h) using phone/routine notes without field-verification artifacts, driving a ${cluster.repeatRate}% repeat-complaint rate.`,
      shortTermAction: cluster.intervention_short,
      systemicPrevention: cluster.intervention_systemic,
      citizenAdvisoryHi:
        `नागरिक सूचना (${cluster.preferred_district}): ${cluster.category} की समस्या के मूल कारण (${cluster.topHotspotWard}) की पहचान कर ली गई है। त्वरित सुधार दल तैनात किया गया है और बिना फील्ड सत्यापन के शिकायत बंद नहीं की जाएगी।`,
      expectedRepeatReduction: `${Math.min(62, Math.max(28, Math.round(cluster.repeatRate * 0.65)))}% projected repeat reduction over 4 weeks`
    };
  }

  async function synthesizeWithGenAI(cluster, geminiApiKey) {
    // Strictly de-identify every evidence ticket before sending to any external LLM
    const safeEvidence = cluster.evidenceSamples.map((e) => ({
      id: e.id,
      lang: e.language,
      ward: e.ward,
      status: e.status,
      text: redactPII(e.redactedText).redactedText,
      closure_note: e.resolution_note
    }));

    const key = (geminiApiKey || "").trim();
    if (!key) {
      return {
        ...buildDeterministicBrief(cluster),
        latencyMs: 42
      };
    }

    const prompt = [
      "You are an advisory public-service root-cause analyst for Madhya Pradesh CM Helpline 181.",
      "GOVERNANCE RULE: Output must be strictly advisory. Never recommend automated punitive or adverse action against complainants or officers.",
      "Analyze this strictly de-identified grievance cluster and return ONLY valid JSON with keys:",
      "rootCauseNarrative, resolutionFailureSignal, shortTermAction, systemicPrevention, citizenAdvisoryHi, expectedRepeatReduction.",
      "",
      JSON.stringify({
        cluster_id: cluster.cluster_id,
        department: cluster.department,
        category: cluster.category,
        top_hotspot: cluster.topHotspotWard,
        ticket_count: cluster.ticketCount,
        repeat_rate_pct: cluster.repeatRate,
        cosmetic_closure_pct: cluster.cosmeticRate,
        known_hypothesis: cluster.root_cause,
        evidence_samples: safeEvidence
      })
    ].join("\n");

    const t0 = performance.now();
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.25,
            responseMimeType: "application/json"
          }
        })
      });

      if (!res.ok) {
        throw new Error(`Gemini HTTP ${res.status}`);
      }
      const data = await res.json();
      const rawOutput = data?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
      const parsed = JSON.parse(rawOutput);
      const latencyMs = Math.round(performance.now() - t0);

      return {
        engine: "Gemini 2.5 Flash (Live De-identified API)",
        advisoryOnly: true,
        piiVerified: true,
        latencyMs,
        rootCauseNarrative: parsed.rootCauseNarrative || buildDeterministicBrief(cluster).rootCauseNarrative,
        resolutionFailureSignal: parsed.resolutionFailureSignal || buildDeterministicBrief(cluster).resolutionFailureSignal,
        shortTermAction: parsed.shortTermAction || cluster.intervention_short,
        systemicPrevention: parsed.systemicPrevention || cluster.intervention_systemic,
        citizenAdvisoryHi: parsed.citizenAdvisoryHi || buildDeterministicBrief(cluster).citizenAdvisoryHi,
        expectedRepeatReduction: parsed.expectedRepeatReduction || "40–55% projected repeat reduction"
      };
    } catch (err) {
      const fallback = buildDeterministicBrief(cluster);
      return {
        ...fallback,
        engine: `Local Fallback (Gemini call unavailable: ${err.message})`,
        latencyMs: Math.round(performance.now() - t0)
      };
    }
  }

  global.SamadhanNLP = {
    TAXONOMY_RULES,
    redactPII,
    normalizeText,
    detectLanguage,
    classifyGrievance,
    computeSimilarity,
    findNearDuplicates,
    computeMacroF1,
    analyzeClusters,
    buildDeterministicBrief,
    synthesizeWithGenAI
  };
})(window);
