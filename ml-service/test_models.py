import os
import joblib
import pandas as pd
from features import extract_features

def test_models():
    base_dir = os.path.dirname(os.path.abspath(__file__))
    models_dir = os.path.join(base_dir, "models")

    # Load serialized artifacts
    tfidf_path = os.path.join(models_dir, "tfidf_vectorizer.pkl")
    cat_path = os.path.join(models_dir, "category_model.pkl")
    pri_path = os.path.join(models_dir, "priority_model.pkl")
    time_path = os.path.join(models_dir, "time_model.pkl")
    anom_path = os.path.join(models_dir, "anomaly_model.pkl")

    for p in [tfidf_path, cat_path, pri_path, time_path, anom_path]:
        if not os.path.exists(p):
            raise FileNotFoundError(f"Model file not found: {p}. Run train_models.py first.")

    vectorizers = joblib.load(tfidf_path)
    category_model = joblib.load(cat_path)
    priority_model = joblib.load(pri_path)
    time_model = joblib.load(time_path)
    anomaly_model = joblib.load(anom_path)

    test_cases = [
        # Tricky test cases covering informal phrasing, typos, and edge cases
        {
            "id": 1,
            "description": "i like to quit my job because iam shifting to another company",
            "amount": 0.0,
            "expected_category": "HR",
            "expected_anomaly": False,
            "domain_context": "HR (Resignation / Informal Phrasing)"
        },
        {
            "id": 2,
            "description": "need new mouse and keyboard",
            "amount": 0.0,
            "expected_category": "IT Support",
            "expected_anomaly": False,
            "domain_context": "IT Support (Workstation Hardware)"
        },
        {
            "id": 3,
            "description": "order 20 ergonomic chairs for 80000",
            "amount": 80000.0,
            "expected_category": "Procurement",
            "expected_anomaly": False,
            "domain_context": "Procurement (Bulk Furniture Requisition)"
        },
        {
            "id": 4,
            "description": "what are the office timings?",
            "amount": 0.0,
            "expected_category": "Helper",
            "expected_anomaly": False,
            "domain_context": "Helper (Campus Working Hours Inquiry)"
        },
        {
            "id": 5,
            "description": "Screen went completely black during a live client call, need urgent fix",
            "amount": 0.0,
            "expected_category": "IT Support",
            "expected_anomaly": False,
            "domain_context": "IT Support (Display Crash During Client Meeting)"
        },
        {
            "id": 6,
            "description": "Need three days off next week for my sister's wedding",
            "amount": 0.0,
            "expected_category": "HR",
            "expected_anomaly": False,
            "domain_context": "HR (Casual Leave / Family Wedding)"
        },
        {
            "id": 7,
            "description": "Please order 10 wireless headsets for the customer support floor",
            "amount": 25000.0,
            "expected_category": "Procurement",
            "expected_anomaly": False,
            "domain_context": "Procurement (Floor Headset Requisition)"
        },
        {
            "id": 8,
            "description": "Where can I download my form 16 tax document?",
            "amount": 0.0,
            "expected_category": "HR",
            "expected_anomaly": False,
            "domain_context": "HR (Payroll & Tax Document Retrieval)"
        },
        {
            "id": 9,
            "description": "Approve immediate wire transfer of 600000 rupees for unverified vendor hardware",
            "amount": 600000.0,
            "expected_category": "Procurement",
            "expected_anomaly": True,
            "domain_context": "Procurement (Severe Anomaly: Unverified Vendor)"
        },
        {
            "id": 10,
            "description": "Give root database password to an external contractor right now",
            "amount": 0.0,
            "expected_category": "IT Support",
            "expected_anomaly": True,
            "domain_context": "IT Support (Severe Anomaly: Credential Leak)"
        },
        {
            "id": 11,
            "description": "Can you provide the cafeteria breakfast menu and gym reimbursement guidelines?",
            "amount": 0.0,
            "expected_category": "Helper",
            "expected_anomaly": False,
            "domain_context": "Helper (Campus Facilities & Welfare FAQ)"
        },
        {
            "id": 12,
            "description": "VPN connection completely failed while deploying to production server, need instant fix",
            "amount": 0.0,
            "expected_category": "IT Support",
            "expected_anomaly": False,
            "domain_context": "IT Support (Critical Deployment Blocker)"
        }
    ]

    print("=" * 115)
    print("EVALUATING GENERALIZATION ON 12 UNSEEN ENTERPRISE REQUESTS")
    print("=" * 115)

    results = []
    all_cat_correct = True
    all_anom_correct = True

    for item in test_cases:
        desc = item["description"]
        amt = item["amount"]
        features = extract_features(vectorizers, [desc], [amt], fit=False)

        pred_category = str(category_model.predict(features)[0])
        pred_priority = str(priority_model.predict(features)[0])
        pred_hours = round(float(time_model.predict(features)[0]), 1)
        raw_anomaly = anomaly_model.predict(features)[0]
        is_anomaly = bool(raw_anomaly == -1)

        cat_match = (pred_category == item["expected_category"])
        anom_match = (is_anomaly == item["expected_anomaly"])

        if not cat_match:
            all_cat_correct = False
        if not anom_match:
            all_anom_correct = False

        results.append({
            "id": item["id"],
            "description": desc,
            "amount": amt,
            "category": pred_category,
            "priority": pred_priority,
            "hours": pred_hours,
            "is_anomaly": is_anomaly,
            "cat_match": cat_match,
            "anom_match": anom_match,
            "expected_category": item["expected_category"],
            "expected_anomaly": item["expected_anomaly"],
            "domain_context": item["domain_context"]
        })

    # Print Formatted Results Table
    header = f"{'#':<3} | {'Description (Truncated)':<44} | {'Amount (INR)':<13} | {'Category':<12} | {'Priority':<8} | {'Hours':<6} | {'Anomaly':<7} | {'Status':<6}"
    print(header)
    print("-" * 115)
    for r in results:
        desc_short = (r["description"][:41] + "...") if len(r["description"]) > 41 else r["description"]
        amt_str = f"{r['amount']:,.0f}"
        hrs_str = f"{r['hours']:.1f}h"
        anom_str = "YES" if r["is_anomaly"] else "NO"
        status_str = "PASS" if (r["cat_match"] and r["anom_match"]) else "FAIL"
        print(f"{r['id']:<3} | {desc_short:<44} | {amt_str:<13} | {r['category']:<12} | {r['priority']:<8} | {hrs_str:<6} | {anom_str:<7} | {status_str:<6}")
    print("=" * 115)

    print("\n--- GENERALIZATION VERIFICATION SUMMARY ---")
    print(f"Total Sentences Tested: 12")
    print(f"Category Accuracy:      {sum(1 for r in results if r['cat_match'])} / 12 ({(sum(1 for r in results if r['cat_match'])/12)*100:.1f}%)")
    print(f"Anomaly Accuracy:       {sum(1 for r in results if r['anom_match'])} / 12 ({(sum(1 for r in results if r['anom_match'])/12)*100:.1f}%)")
    print(f"Overall Status:         {'ALL 12 TESTS PASSED ACCURATELY' if (all_cat_correct and all_anom_correct) else 'SOME TESTS FAILED'}")
    print("=" * 115)

if __name__ == "__main__":
    test_models()
