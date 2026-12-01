import os
import joblib
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from features import extract_features

# Global model store
models = {}

def load_models():
    """Load all serialized machine learning models and vectorizers from disk."""
    base_dir = os.path.dirname(os.path.abspath(__file__))
    models_dir = os.path.join(base_dir, "models")

    paths = {
        "tfidf": os.path.join(models_dir, "tfidf_vectorizer.pkl"),
        "category": os.path.join(models_dir, "category_model.pkl"),
        "priority": os.path.join(models_dir, "priority_model.pkl"),
        "time": os.path.join(models_dir, "time_model.pkl"),
        "anomaly": os.path.join(models_dir, "anomaly_model.pkl")
    }

    for name, path in paths.items():
        if not os.path.exists(path):
            raise FileNotFoundError(f"Required model artifact '{name}' not found at: {path}")
        models[name] = joblib.load(path)

    print(f"[x] Successfully loaded all 4 models and dual TF-IDF vectorizer bundle from: {models_dir}")

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Load models into memory
    load_models()
    yield
    # Shutdown: Clean up memory
    models.clear()

app = FastAPI(
    title="Enterprise ML Service",
    description="Machine Learning service for request classification, SLA estimation, and anomaly detection.",
    version="2.0.0",
    lifespan=lifespan
)

# Enable CORS for frontend and backend access
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class PredictRequest(BaseModel):
    description: str = Field(..., description="Enterprise request text description", example="Screen went completely black during a live client call, need urgent fix")
    amount: float = Field(0.0, description="Monetary amount in INR associated with request", example=0.0)

class PredictResponse(BaseModel):
    category: str = Field(..., description="Predicted category: IT Support, HR, Procurement, or Helper")
    priority: str = Field(..., description="Predicted priority level: Low, Medium, or High")
    estimated_hours: float = Field(..., description="Estimated resolution SLA time in hours")
    is_anomaly: bool = Field(..., description="True if detected as an anomalous or suspicious request")

@app.get("/")
def health_check():
    """Health check endpoint to verify service availability."""
    return {"status": "ML Service Running"}

@app.post("/reload")
def reload_models_endpoint():
    """Hot-reloads all serialized machine learning models from disk."""
    load_models()
    return {"status": "Models successfully reloaded from disk", "models_loaded": list(models.keys())}

@app.post("/predict", response_model=PredictResponse)
def predict_request(req: PredictRequest):
    """
    Accepts request description and amount, computes unified dual-TF-IDF and domain density features,
    and returns predictions from the 4 trained Scikit-learn models.
    """
    if "tfidf" not in models:
        load_models()

    try:
        # 1. Feature Extraction (Word TF-IDF + Char-WB TF-IDF + Domain Density + Amount)
        features = extract_features(
            vectorizers=models["tfidf"],
            descriptions=[req.description],
            amounts=[req.amount],
            fit=False
        )

        # 2. Category Prediction
        category = str(models["category"].predict(features)[0])

        # 3. Priority Prediction
        priority = str(models["priority"].predict(features)[0])

        # 4. Processing Hours Prediction
        estimated_hours = round(float(models["time"].predict(features)[0]), 1)

        # 5. Anomaly Detection (-1 = Anomaly, 1 = Normal)
        raw_anomaly = models["anomaly"].predict(features)[0]
        is_anomaly = bool(raw_anomaly == -1)

        return PredictResponse(
            category=category,
            priority=priority,
            estimated_hours=estimated_hours,
            is_anomaly=is_anomaly
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Inference error: {str(e)}")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=False)
