import numpy as np
from scipy.sparse import hstack
from sklearn.feature_extraction.text import TfidfVectorizer

# Smart Domain Signal Keywords
URGENT_KEYWORDS = [
    "urgent", "urgently", "immediately", "asap", "critical", "live", "client",
    "down", "crash", "crashed", "deadline", "emergency", "instant", "blocker"
]

SECURITY_KEYWORDS = [
    "root", "password", "external", "bypass", "without approval", "dump", "mass",
    "unverified", "exfiltrate", "jailbreak", "override", "backdoor", "trojan",
    "unmonitored", "deactivation", "deactivate firewall", "expunge"
]

QUESTION_KEYWORDS = [
    "how", "what", "where", "when", "who", "which", "policy", "process", "guide",
    "guidelines", "procedure", "?"
]

HR_KEYWORDS = [
    "quit", "quiting", "resign", "resigning", "resignation", "shifting to another company",
    "shifting", "relieving", "experience certificate", "exit interview", "last working day",
    "lwd", "handover", "notice period", "settlement", "fnf", "leave", "leaves", "vacation",
    "sick leave", "casual leave", "maternity", "paternity", "bereavement", "wedding",
    "days off", "time off", "comp-off", "payslip", "salary", "hike", "appraisal", "bonus",
    "pf", "epf", "uan", "form 16", "tax document", "tds", "hra", "mediclaim",
    "insurance", "onboarding", "attendance", "biometric", "transfer", "internal transfer",
    "role change", "hr", "posh", "grievance", "hire", "hiring", "recruit", "recruiting",
    "recruitment", "headcount", "ml engineer", "data scientist", "developer for", "engineer for",
    "staffing", "open position", "talent acquisition", "resource allocation",
    "employment verification", "salary certificate", "bonafide", "visa support letter"
]

IT_KEYWORDS = [
    "laptop", "screen", "black screen", "monitor", "display", "keyboard", "mouse",
    "printer", "headset", "charger", "battery", "touchpad", "trackpad", "docking",
    "hdmi", "usb", "vpn", "wi-fi", "wifi", "internet", "server", "crash", "network",
    "latency", "dns", "bastion", "install", "software", "license key", "outlook",
    "teams", "slack", "password reset", "mfa", "authenticator", "active directory",
    "admin access", "credentials", "ssh", "bitlocker", "docker", "vscode", "antivirus",
    "pod", "power supply", "boot", "desktop", "hardware", "not working properly",
    "screen flickering", "cracked screen", "dead battery", "flickering", "aws",
    "database admin", "admin write", "admin write access", "production aws", "root access",
    "ssl error", "ssl handshake", "handshake failure", "broken monitor", "sso", "okta"
]

PROC_KEYWORDS = [
    "buy", "order", "purchase", "procure", "procurement", "quotation", "quote",
    "vendor", "invoice", "wire transfer", "bulk", "chairs", "standing desk", "desks",
    "subscription renewal", "stationery", "supplies", "po", "purchase order",
    "requisition", "supplier", "rfp", "toner", "pantry", "headsets for", "mesh chairs",
    "lakh", "lakhs", "inr", "₹", "rupees", "budget", "figma", "license bundle",
    "place an order", "place a order", "bulk order", "ergonomic"
]

HELPER_KEYWORDS = [
    "how to", "how do i", "how can i", "what is", "what are", "where can i", "where is",
    "when is", "who is", "who to", "explain", "office timings", "timings",
    "core working hours", "cafeteria", "lunch timings", "breakfast menu", "parking permit",
    "parking", "brand logo", "guidelines", "policy", "relocation policy", "expense policy",
    "leave policy", "wfh policy", "travel allowance", "cab reimbursement", "visitor gate pass",
    "visitor", "lost and found", "travel desk", "access card", "guest wi-fi",
    "public holiday", "suggestion", "referral scheme", "lanyard", "star performer",
    "counseling", "hot desk", "boardroom", "dress code", "menu and gym",
    "how to install proxy", "install proxy", "proxy server", "steps to configure",
    "guide on how", "company policy on", "who is the ceo"
]

def init_vectorizers():
    """Create fresh Word TF-IDF and Character-WB TF-IDF vectorizers."""
    word_tfidf = TfidfVectorizer(
        ngram_range=(1, 3),
        max_features=4000,
        sublinear_tf=True,
        stop_words="english"
    )
    char_tfidf = TfidfVectorizer(
        analyzer="char_wb",
        ngram_range=(3, 5),
        max_features=3000,
        sublinear_tf=True
    )
    return {"word": word_tfidf, "char": char_tfidf}

def extract_features(vectorizers, descriptions, amounts, fit=False):
    """
    Extract comprehensive features:
    1. Word TF-IDF (1-3 ngrams, 4000 max features)
    2. Character-WB TF-IDF (3-5 ngrams, 3000 max features)
    3. Explicit domain keyword density scores (HR, IT, Procurement, Helper)
    4. Explicit signal flags (Urgent, Security Risk, Question)
    5. Normalized Amount (INR / 50000)
    """
    word_vec = vectorizers["word"] if isinstance(vectorizers, dict) else vectorizers[0]
    char_vec = vectorizers["char"] if isinstance(vectorizers, dict) else vectorizers[1]

    if fit:
        X_w = word_vec.fit_transform(descriptions)
        X_c = char_vec.fit_transform(descriptions)
    else:
        X_w = word_vec.transform(descriptions)
        X_c = char_vec.transform(descriptions)

    signals = []
    for d, a in zip(descriptions, amounts):
        text = str(d).lower()
        words = text.split()
        n = max(1, len(words))

        hr_c = sum(1 for k in HR_KEYWORDS if k in text)
        it_c = sum(1 for k in IT_KEYWORDS if k in text)
        proc_c = sum(1 for k in PROC_KEYWORDS if k in text)
        helper_c = sum(1 for k in HELPER_KEYWORDS if k in text)

        hr_score = hr_c / n
        it_score = it_c / n
        proc_score = proc_c / n
        helper_score = helper_c / n

        has_urgent = 1.0 if any(k in text for k in URGENT_KEYWORDS) else 0.0
        has_security = 1.0 if any(k in text for k in SECURITY_KEYWORDS) else 0.0
        has_question = 1.0 if any(k in text for k in QUESTION_KEYWORDS) else 0.0
        amt_norm = float(a) / 50000.0

        signals.append([
            hr_score * 3.0, it_score * 3.0, proc_score * 3.0, helper_score * 3.0,
            has_urgent * 2.0, has_security * 5.0, has_question * 2.0, amt_norm
        ])

    X_signals = np.array(signals, dtype=float)
    return hstack([X_w, X_c, X_signals]).tocsr()
