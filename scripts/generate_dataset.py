"""
SamadhanSetu AI — Synthetic De-Identified MP CM Helpline 181 Dataset Generator
Generates realistic bilingual (Hindi Devanagari, Hinglish, English) grievance records
across 5 pilot districts in Madhya Pradesh over a 10-week pilot window, including
reopen chains, premature/cosmetic closures, duplicate clusters, and ground-truth labels.
"""

import csv
import json
import os
import random
from datetime import datetime, timedelta

SEED = 181
random.seed(SEED)

DISTRICTS = {
    "Bhopal": {
        "code": "BPL",
        "lat": 23.2599,
        "lon": 77.4126,
        "svg_x": 330,
        "svg_y": 245,
        "wards": [
            "Kolar Ward 80",
            "Kolar Ward 82",
            "Bairagarh Ward 4",
            "Govindpura Ward 62",
            "TT Nagar Ward 31",
            "Shahpura Ward 49",
        ],
    },
    "Indore": {
        "code": "IDR",
        "lat": 22.7196,
        "lon": 75.8577,
        "svg_x": 185,
        "svg_y": 290,
        "wards": [
            "Vijay Nagar Ward 37",
            "Rajwada Ward 12",
            "Rau Ward 75",
            "Banganga Ward 18",
            "Bhawarkuan Ward 64",
        ],
    },
    "Jabalpur": {
        "code": "JBP",
        "lat": 23.1815,
        "lon": 79.9864,
        "svg_x": 540,
        "svg_y": 255,
        "wards": [
            "Adhartal Ward 44",
            "Ranjhi Ward 52",
            "Garha Ward 19",
            "Civil Lines Ward 27",
            "Ghamapur Ward 36",
        ],
    },
    "Gwalior": {
        "code": "GWL",
        "lat": 26.2183,
        "lon": 78.1828,
        "svg_x": 380,
        "svg_y": 85,
        "wards": [
            "Morar Ward 22",
            "Lashkar Ward 41",
            "Thatipur Ward 15",
            "Bahodapur Ward 08",
        ],
    },
    "Ujjain": {
        "code": "UJN",
        "lat": 23.1765,
        "lon": 75.7885,
        "svg_x": 165,
        "svg_y": 225,
        "wards": [
            "Freeganj Ward 14",
            "Nanakheda Ward 48",
            "Mahakal Ward 07",
            "Agar Road Ward 29",
        ],
    },
}

ROOT_CAUSE_PATTERNS = [
    {
        "cluster_id": "RC-PHE-01",
        "department": "Public Health Engineering (Water Supply)",
        "category": "Irregular / Low-Pressure Water Supply",
        "root_cause": "Submersible booster pump burnout & feeder voltage sag during 5–8 AM supply slot",
        "preferred_district": "Bhopal",
        "preferred_wards": ["Kolar Ward 80", "Kolar Ward 82"],
        "severity": "Critical",
        "emerging_week": 8,
        "count": 28,
        "reopen_prob": 0.64,
        "cosmetic_close_prob": 0.52,
        "intervention_short": "Deploy mobile backup pump & coordinate 5–8 AM feeder stabilization with MPMKVVCL.",
        "intervention_systemic": "Install automated dry-run voltage cutoff relays and require geo-tagged pressure-gauge photo before ticket closure.",
        "templates": [
            ("hi", "कोलार वार्ड में पिछले 5 दिनों से सुबह नल में पानी नहीं आ रहा है, मोटर जलने की वजह से सप्लाई बंद है।"),
            ("hinglish", "Subah 6 baje pani ki supply bilkul nahi aa rahi hai, line me pressure zero hai 4 din se."),
            ("en", "No municipal tap water supply in our lane for 4 days; overhead tank line remains dry after pump trip."),
            ("hi", "शिकायत बंद कर दी गई बिना पानी आए, अभी भी टंकी खाली है और हैंडपंप भी खराब है।"),
            ("hinglish", "Ticket bina check kiye close kar diya, aaj bhi Kolar area me pani nahi aaya."),
        ],
    },
    {
        "cluster_id": "RC-ENE-02",
        "department": "Energy (DISCOM / MPMKVVCL)",
        "category": "Frequent Unscheduled Power Cuts & Voltage Fluctuation",
        "root_cause": "Overloaded 11kV distribution transformer (DTR-14) oil overheating during evening peak load",
        "preferred_district": "Indore",
        "preferred_wards": ["Banganga Ward 18", "Rau Ward 75"],
        "severity": "High",
        "emerging_week": 7,
        "count": 24,
        "reopen_prob": 0.58,
        "cosmetic_close_prob": 0.45,
        "intervention_short": "Schedule night load-balancing split across adjacent feeder and top up transformer oil.",
        "intervention_systemic": "Upgrade DTR capacity from 100kVA to 250kVA and auto-link smart feeder trip logs to prevent premature ticket closures.",
        "templates": [
            ("hi", "शाम 7 से रात 11 बजे तक रोज बिजली कट रही है और वोल्टेज कम-ज्यादा होने से फ्रिज खराब हो रहा है।"),
            ("hinglish", "Roz sham ko light trip ho rahi hai, transformer se spark aa raha hai aur voltage bahut low hai."),
            ("en", "Repeated evening power outages and severe voltage fluctuation near feeder 14; complaint closed as 'line normal' twice."),
            ("hinglish", "Lineman ne bina aaye hi complaint close kar di, abhi bhi phase ud gaya hai."),
        ],
    },
    {
        "cluster_id": "RC-FCS-03",
        "department": "Food & Civil Supplies (PDS)",
        "category": "Ration Distribution Delay / Biometric Failure",
        "root_cause": "AEBAS e-KYC biometric server timeout & stock reconciliation lag at Fair Price Shops (10 AM–1 PM)",
        "preferred_district": "Jabalpur",
        "preferred_wards": ["Adhartal Ward 44", "Ranjhi Ward 52"],
        "severity": "High",
        "emerging_week": 6,
        "count": 22,
        "reopen_prob": 0.55,
        "cosmetic_close_prob": 0.38,
        "intervention_short": "Enable OTP/iris fallback window during 10 AM–1 PM server congestion and publish daily FPS stock SMS.",
        "intervention_systemic": "Stagger e-POS sync batching off-peak and mandate biometric receipt ID for PDS grievance closure.",
        "templates": [
            ("hi", "राशन दुकान पर अंगूठा मशीन काम नहीं कर रही है, 3 दिन से गेहूं और चावल नहीं मिला।"),
            ("hinglish", "FPS ration shop pe e-KYC biometric fail ho raha hai, server down bol kar wapas bhej dete hain."),
            ("en", "PDS ration dealer turning away beneficiaries citing AEBAS server timeout and pending stock allocation."),
            ("hi", "दुकानदार ने झूठी रिपोर्ट लगाकर शिकायत बंद करवा दी, अभी तक राशन नहीं मिला है।"),
        ],
    },
    {
        "cluster_id": "RC-UAD-04",
        "department": "Urban Administration & Housing",
        "category": "Sewer Overflow & Blocked Storm Drain",
        "root_cause": "Silted junction manhole & missing desilting contractor log verification prior to monsoon/cleaning cycle",
        "preferred_district": "Gwalior",
        "preferred_wards": ["Morar Ward 22", "Bahodapur Ward 08"],
        "severity": "High",
        "emerging_week": 5,
        "count": 21,
        "reopen_prob": 0.60,
        "cosmetic_close_prob": 0.48,
        "intervention_short": "Deploy jetting-cum-suction machine to Ward 22/08 junction chambers within 48 hours.",
        "intervention_systemic": "Mandate before/after geo-tagged chamber photo and ward supervisor sign-off before marking sanitation tickets resolved.",
        "templates": [
            ("hi", "नाली जाम होने से गंदा पानी सड़क और घरों के सामने भर रहा है, मच्छर और बदबू बहुत है।"),
            ("hinglish", "Gali me sewer chamber overflow ho raha hai, 1 hafte se safai gaadi nahi aayi."),
            ("en", "Blocked main sewer line causing backflow into residential lane; ticket marked resolved without jetting team visit."),
            ("hinglish", "Nali safai ki shikayat dobara kholni padi kyunki kachra wahi pada hai."),
        ],
    },
    {
        "cluster_id": "RC-REV-05",
        "department": "Revenue & Land Records",
        "category": "Mutation / Namantaran & Khasra Correction Delay",
        "root_cause": "Pending Patwari field report queue & missing SMS notice for hearing dates at Tehsil desk",
        "preferred_district": "Ujjain",
        "preferred_wards": ["Nanakheda Ward 48", "Agar Road Ward 29"],
        "severity": "Medium",
        "emerging_week": 4,
        "count": 19,
        "reopen_prob": 0.50,
        "cosmetic_close_prob": 0.35,
        "intervention_short": "Conduct 2-day Tehsil camp to clear >45-day mutation backlog and send automated Hindi hearing SMS.",
        "intervention_systemic": "Auto-flag files idle >21 days at Patwari stage and block 'applicant absent' closure without SMS delivery receipt.",
        "templates": [
            ("hi", "नामांतरण आवेदन 60 दिन से लंबित है, पटवारी रिपोर्ट जमा नहीं हुई और तारीख की सूचना भी नहीं मिली।"),
            ("hinglish", "Khasra sudhar aur namantaran 2 mahine se atka hai, tehsil me bina bataye file close dikha di."),
            ("en", "Land mutation (Namantaran) pending beyond SLA; closed citing 'applicant absent' without prior hearing SMS."),
            ("hi", "खसरा नकल में नाम त्रुटि सुधार के लिए तीसरी बार शिकायत दर्ज की है।"),
        ],
    },
    {
        "cluster_id": "RC-PHE-06",
        "department": "Public Health Engineering (Water Supply)",
        "category": "Contaminated / Muddy Water Supply",
        "root_cause": "Cross-contamination from damaged drinking pipeline passing adjacent to open drain joint",
        "preferred_district": "Indore",
        "preferred_wards": ["Rajwada Ward 12", "Bhawarkuan Ward 64"],
        "severity": "Critical",
        "emerging_week": 9,
        "count": 18,
        "reopen_prob": 0.67,
        "cosmetic_close_prob": 0.42,
        "intervention_short": "Isolate damaged distribution branch, issue boil-water advisory, and supply water tankers immediately.",
        "intervention_systemic": "Replace corroded GI pipe stretch with HDPE sleeve and mandate chlorine residual test entry for quality tickets.",
        "templates": [
            ("hi", "नल से बदबूदार और गंदा मटमैला पानी आ रहा है, बच्चों को पेट की बीमारी हो रही है।"),
            ("hinglish", "Pipeline leakage ke karan nali ka ganda paani peene ke paani me mil raha hai."),
            ("en", "Foul-smelling turbid water from municipal tap for 3 days; urgent pipeline leak repair required."),
        ],
    },
    {
        "cluster_id": "RC-UAD-07",
        "department": "Urban Administration & Housing",
        "category": "Non-Functional Streetlights & Dark Spots",
        "root_cause": "Timer-contactor failure on feeder pillar & lack of preventive night audit on main approach roads",
        "preferred_district": "Bhopal",
        "preferred_wards": ["Govindpura Ward 62", "Shahpura Ward 49"],
        "severity": "Medium",
        "emerging_week": 6,
        "count": 16,
        "reopen_prob": 0.44,
        "cosmetic_close_prob": 0.31,
        "intervention_short": "Replace faulty timer-contactor on Feeder Pillar #7 and restore 24 LED poles.",
        "intervention_systemic": "Tag streetlight poles by pillar ID in CM Helpline intake so multiple single-pole tickets auto-merge to pillar repair.",
        "templates": [
            ("hi", "मुख्य सड़क की 15 स्ट्रीट लाइट एक महीने से बंद हैं, रात में अंधेरा रहने से दुर्घटना का डर है।"),
            ("hinglish", "Street light pole band padi hai 2 hafte se, raat ko chalna mushkil hai."),
            ("en", "Entire stretch of LED streetlights non-functional near junction; individual pole tickets keep closing without pillar check."),
        ],
    },
    {
        "cluster_id": "RC-ENE-08",
        "department": "Energy (DISCOM / MPMKVVCL)",
        "category": "Inflated / Erroneous Electricity Billing",
        "root_cause": "Estimated average billing due to faulty smart meter RF sync & unverified meter-reader photo",
        "preferred_district": "Jabalpur",
        "preferred_wards": ["Garha Ward 19", "Civil Lines Ward 27"],
        "severity": "Medium",
        "emerging_week": 5,
        "count": 17,
        "reopen_prob": 0.53,
        "cosmetic_close_prob": 0.40,
        "intervention_short": "Trigger batch meter audit for RF-offline meters and issue revised provisional bills without late surcharge.",
        "intervention_systemic": "Require OCR meter-reading photo verification whenever monthly kWh jumps >2.2x historical median.",
        "templates": [
            ("hi", "मीटर रीडिंग लिए बिना औसत बिल 9500 रुपये भेज दिया गया है, सुधार नहीं हो रहा।"),
            ("hinglish", "Bijli bill bahut zyada aaya hai, meter reading galat daal di gayi hai."),
            ("en", "Electricity bill inflated 3x due to estimated billing; grievance closed saying 'bill as per system' without meter check."),
        ],
    },
]

# Synthetic realistic PII snippets (strictly fictional) to demonstrate PII redaction guardrails
FAKE_NAMES = ["Ramesh Verma", "Sunita Patel", "Mahesh Tiwari", "Anita Chouhan", "Deepak Sharma", "Kavita Yadav"]
CLOSURE_REASONS_COSMETIC = [
    "Resolved over phone call — complainant satisfied",
    "Closed: complainant unreachable on first attempt",
    "Field status marked normal as per routine log",
    "Disposed — forwarded to sub-division",
]
CLOSURE_REASONS_VERIFIED = [
    "Replaced burnt pump coil & verified 1.8 bar pressure at ward tail-end",
    "Transformer load balanced & thermal check logged",
    "Ration distributed via fallback OTP; e-POS receipt attached",
    "Desilting completed with geo-tagged chamber photo",
    "Mutation order issued and SMS delivered to applicant",
]


def maybe_inject_pii(text: str, idx: int) -> str:
    """Injects fictional PII in ~20% of raw intake records so the PII Redactor can demonstrate redaction."""
    if idx % 5 == 0:
        name = FAKE_NAMES[idx % len(FAKE_NAMES)]
        phone = f"98{70000000 + (idx * 137) % 29999999}"
        return f"{text} (Caller: {name}, Mob: {phone})"
    if idx % 11 == 0:
        aadhaar = f"{2345 + (idx % 7000)} {4100 + (idx % 5000)} {8100 + (idx % 1800)}"
        return f"{text} [ID ref: {aadhaar}]"
    return text


def generate():
    base_date = datetime(2026, 9, 21, 8, 30)  # 10-week window leading to Nov 30, 2026
    records = []
    ticket_num = 1001

    for pattern in ROOT_CAUSE_PATTERNS:
        district = pattern["preferred_district"]
        wards = pattern["preferred_wards"]
        # Add 15% spillover into another district to test cross-district pattern matching
        all_districts = list(DISTRICTS.keys())

        for i in range(pattern["count"]):
            is_spillover = (i % 7 == 6)
            d_name = all_districts[(all_districts.index(district) + 1) % len(all_districts)] if is_spillover else district
            w_name = random.choice(DISTRICTS[d_name]["wards"]) if is_spillover else random.choice(wards)

            # Concentrate emerging issues in later weeks
            if i >= pattern["count"] * 0.45:
                week_idx = random.randint(pattern["emerging_week"], 10)
            else:
                week_idx = random.randint(1, max(1, pattern["emerging_week"] - 1))

            day_offset = (week_idx - 1) * 7 + random.randint(0, 6)
            created_dt = base_date + timedelta(days=day_offset, hours=random.randint(0, 11), minutes=random.randint(0, 59))

            lang, raw_tpl = random.choice(pattern["templates"])
            raw_text = maybe_inject_pii(raw_tpl, ticket_num)

            is_reopen = random.random() < pattern["reopen_prob"]
            reopen_count = random.choice([1, 2, 3]) if is_reopen else 0
            cosmetic_close = is_reopen and (random.random() < pattern["cosmetic_close_prob"])

            if is_reopen and cosmetic_close:
                status = "Reopened"
                resolution_note = random.choice(CLOSURE_REASONS_COSMETIC)
                resolution_hours = random.randint(2, 14)  # Suspiciously fast closure
                field_artifact = False
            elif is_reopen:
                status = random.choice(["Reopened", "In Progress"])
                resolution_note = random.choice(CLOSURE_REASONS_COSMETIC)
                resolution_hours = random.randint(18, 72)
                field_artifact = False
            else:
                status = random.choice(["Resolved", "Resolved", "In Progress"])
                resolution_note = random.choice(CLOSURE_REASONS_VERIFIED) if status == "Resolved" else "Assigned to field engineer"
                resolution_hours = random.randint(24, 120)
                field_artifact = (status == "Resolved")

            # Slight coordinate jitter around district center
            d_info = DISTRICTS[d_name]
            lat = round(d_info["lat"] + random.uniform(-0.045, 0.045), 4)
            lon = round(d_info["lon"] + random.uniform(-0.045, 0.045), 4)

            # Parent ticket id for repeat chains
            parent_id = None
            if is_reopen and i > 0:
                parent_id = f"CM181-2026-{ticket_num - random.randint(1, min(3, i))}"

            records.append({
                "id": f"CM181-2026-{ticket_num}",
                "created_at": created_dt.strftime("%Y-%m-%d %H:%M"),
                "week": week_idx,
                "district": d_name,
                "ward": w_name,
                "lat": lat,
                "lon": lon,
                "language": lang,
                "channel": random.choice(["181 Voice (Consented STT)", "181 Voice (Consented STT)", "CM Helpline Portal", "Mobile App"]),
                "stt_consented": True,
                "raw_text": raw_text,
                "true_department": pattern["department"],
                "true_category": pattern["category"],
                "true_cluster_id": pattern["cluster_id"],
                "status": status,
                "reopen_count": reopen_count,
                "is_repeat": is_reopen,
                "parent_ticket_id": parent_id,
                "resolution_note": resolution_note,
                "resolution_hours": resolution_hours,
                "field_artifact_verified": field_artifact,
                "cosmetic_closure_flag": cosmetic_close,
            })
            ticket_num += 1

    # Sort chronologically newest first for UI convenience
    records.sort(key=lambda r: r["created_at"], reverse=True)

    # Pilot 10-week longitudinal series (Week 1-4 Baseline, Week 5-7 Shadow Mode, Week 8-10 Officer-in-the-Loop Pilot)
    pilot_weeks = [
        {"week": "W1", "phase": "Baseline", "total_tickets": 142, "repeat_rate": 38.4, "tti_hours": 134, "f1": 0.74, "action_closure": 41},
        {"week": "W2", "phase": "Baseline", "total_tickets": 150, "repeat_rate": 39.1, "tti_hours": 128, "f1": 0.75, "action_closure": 43},
        {"week": "W3", "phase": "Baseline", "total_tickets": 148, "repeat_rate": 37.8, "tti_hours": 126, "f1": 0.76, "action_closure": 42},
        {"week": "W4", "phase": "Baseline", "total_tickets": 156, "repeat_rate": 38.9, "tti_hours": 120, "f1": 0.77, "action_closure": 45},
        {"week": "W5", "phase": "Shadow AI", "total_tickets": 154, "repeat_rate": 35.2, "tti_hours": 64, "f1": 0.84, "action_closure": 56},
        {"week": "W6", "phase": "Shadow AI", "total_tickets": 161, "repeat_rate": 31.8, "tti_hours": 46, "f1": 0.87, "action_closure": 64},
        {"week": "W7", "phase": "Shadow AI", "total_tickets": 158, "repeat_rate": 28.4, "tti_hours": 34, "f1": 0.89, "action_closure": 71},
        {"week": "W8", "phase": "Pilot Live", "total_tickets": 149, "repeat_rate": 24.1, "tti_hours": 22, "f1": 0.91, "action_closure": 79},
        {"week": "W9", "phase": "Pilot Live", "total_tickets": 138, "repeat_rate": 20.6, "tti_hours": 18, "f1": 0.92, "action_closure": 84},
        {"week": "W10", "phase": "Pilot Live", "total_tickets": 129, "repeat_rate": 17.8, "tti_hours": 14, "f1": 0.93, "action_closure": 88},
    ]

    cluster_catalog = []
    for p in ROOT_CAUSE_PATTERNS:
        cluster_catalog.append({
            "cluster_id": p["cluster_id"],
            "department": p["department"],
            "category": p["category"],
            "root_cause": p["root_cause"],
            "preferred_district": p["preferred_district"],
            "preferred_wards": p["preferred_wards"],
            "severity": p["severity"],
            "emerging_week": p["emerging_week"],
            "intervention_short": p["intervention_short"],
            "intervention_systemic": p["intervention_systemic"],
        })

    os.makedirs("data", exist_ok=True)
    bundle = {
        "meta": {
            "generated_at": datetime.now().isoformat(timespec="seconds"),
            "seed": SEED,
            "total_records": len(records),
            "pilot_scope": "5 MP Districts (Bhopal, Indore, Jabalpur, Gwalior, Ujjain) · 10 Weeks",
            "governance_notice": "De-identified synthetic CM Helpline 181 pilot dataset. Advisory only — no automated adverse action.",
        },
        "districts": DISTRICTS,
        "clusters": cluster_catalog,
        "pilot_weeks": pilot_weeks,
        "grievances": records,
    }

    with open("data/grievances_sample.json", "w", encoding="utf-8") as f:
        json.dump(bundle, f, ensure_ascii=False, indent=2)

    csv_fields = [
        "id", "created_at", "week", "district", "ward", "language", "channel",
        "true_department", "true_category", "true_cluster_id", "status",
        "reopen_count", "is_repeat", "cosmetic_closure_flag", "resolution_hours", "raw_text"
    ]
    with open("data/grievances_sample.csv", "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=csv_fields)
        writer.writeheader()
        for r in records:
            writer.writerow({k: r[k] for k in csv_fields})

    # Write browser-ready data.js (works on GitHub Pages, local Python server, or file://)
    with open("data.js", "w", encoding="utf-8") as f:
        f.write("// Auto-generated by scripts/generate_dataset.py — De-identified MP CM Helpline 181 Pilot Data\n")
        f.write("window.SAMADHAN_DATA = ")
        json.dump(bundle, f, ensure_ascii=False, indent=2)
        f.write(";\n")

    print(f"Generated {len(records)} records across {len(cluster_catalog)} root-cause clusters.")


if __name__ == "__main__":
    generate()
