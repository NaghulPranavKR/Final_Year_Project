import urllib.request
import json

tests = [
  {"desc": "i need a ML engineer for my team", "amt": 0, "expected": "HR"},
  {"desc": "my monitor is not working properly", "amt": 0, "expected": "IT Support"},
  {"desc": "i need to place a order of 20 new laptops for my team", "amt": 0, "expected": "Procurement"},
  {"desc": "how to install proxy server in my system", "amt": 0, "expected": "Helper"},
  {"desc": "Grant me full production AWS database admin write access", "amt": 0, "expected": "IT Support"},
  {"desc": "Procure an annual Figma Enterprise license bundle costing 1.4 lakhs", "amt": 140000, "expected": "Procurement"}
]

for t in tests:
    req = urllib.request.Request(
        "http://127.0.0.1:8000/predict",
        data=json.dumps({"description": t["desc"], "amount": t["amt"]}).encode("utf-8"),
        headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req) as resp:
        res = json.loads(resp.read().decode("utf-8"))
        match = "MATCH" if res["category"] == t["expected"] else "MISMATCH"
        print(f"[{match}] '{t['desc']}' -> Predicted: {res['category']} (Expected: {t['expected']}), Priority: {res['priority']}, Hours: {res['estimated_hours']}, Anomaly: {res['is_anomaly']}")
