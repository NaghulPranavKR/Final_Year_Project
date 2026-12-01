import os
import joblib
import pandas as pd
import numpy as np

from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestRegressor
from sklearn.model_selection import train_test_split
from sklearn.metrics import (
    accuracy_score,
    f1_score,
    precision_score,
    recall_score,
    mean_absolute_error,
    mean_squared_error,
    r2_score
)

from features import init_vectorizers, extract_features

def train_all_models():
    base_dir = os.path.dirname(os.path.abspath(__file__))
    data_path = os.path.join(base_dir, "data", "enterprise_requests.csv")
    models_dir = os.path.join(base_dir, "models")
    os.makedirs(models_dir, exist_ok=True)

    print("=" * 85)
    print("STEP 1: LOADING 10,000-RECORD BALANCED DATASET")
    print("=" * 85)
    if not os.path.exists(data_path):
        raise FileNotFoundError(f"Dataset not found at {data_path}. Run generate_data.py first.")

    df = pd.read_csv(data_path)
    print(f"Loaded {len(df)} records from {data_path}")
    print(f"Columns: {list(df.columns)}")
    print(f"Category Distribution:\n{df['category'].value_counts().to_dict()}")
    print(f"Priority Distribution:\n{df['priority'].value_counts().to_dict()}")
    print(f"Anomalies: {df['is_anomaly'].sum()} ({(df['is_anomaly'].mean() * 100):.2f}%)")

    print("\n" + "=" * 85)
    print("STEP 2: FEATURE ENGINEERING (WORD TF-IDF + CHAR-WB TF-IDF + DOMAIN DENSITY + AMOUNT)")
    print("=" * 85)
    vectorizers = init_vectorizers()
    X = extract_features(vectorizers, df["description"], df["amount"], fit=True)

    print(f"Word TF-IDF Vocabulary:    {len(vectorizers['word'].vocabulary_)} features")
    print(f"Char-WB TF-IDF Vocabulary: {len(vectorizers['char'].vocabulary_)} features")
    print(f"Total Feature Matrix Shape: {X.shape}")

    # Target encodings
    # For anomaly detection: -1 = Anomaly, 1 = Normal (Standard Scikit-learn Anomaly API)
    y_anom_encoded = np.where(df["is_anomaly"] == 1, -1, 1)

    # Train / Test split (80% train, 20% test, stratified by category)
    X_train, X_test, y_cat_tr, y_cat_te, y_pri_tr, y_pri_te, y_time_tr, y_time_te, y_anom_tr, y_anom_te = train_test_split(
        X,
        df["category"],
        df["priority"],
        df["processing_hours"],
        y_anom_encoded,
        test_size=0.2,
        random_state=42,
        stratify=df["category"]
    )
    print(f"Training Samples: {X_train.shape[0]} | Testing Samples: {X_test.shape[0]}")

    print("\n" + "=" * 85)
    print("STEP 3: TRAINING & EVALUATING PRODUCTION ML MODELS")
    print("=" * 85)

    # 1. Category Classifier (Balanced Logistic Regression)
    print("\n[1/4] Training Category Classifier (Balanced Multinomial Logistic Regression)...")
    cat_eval = LogisticRegression(max_iter=1000, class_weight="balanced", C=2.0)
    cat_eval.fit(X_train, y_cat_tr)
    y_cat_pred = cat_eval.predict(X_test)
    cat_acc = accuracy_score(y_cat_te, y_cat_pred)
    cat_f1_weighted = f1_score(y_cat_te, y_cat_pred, average="weighted")
    cat_f1_macro = f1_score(y_cat_te, y_cat_pred, average="macro")
    print(f"  -> Category Accuracy:   {cat_acc * 100:.2f}%")
    print(f"  -> Category F1-Score:   {cat_f1_weighted:.4f} (Weighted) | {cat_f1_macro:.4f} (Macro)")

    # 2. Priority Classifier (Balanced Logistic Regression)
    print("\n[2/4] Training Priority Classifier (Balanced Multinomial Logistic Regression)...")
    pri_eval = LogisticRegression(max_iter=1000, class_weight="balanced", C=2.0)
    pri_eval.fit(X_train, y_pri_tr)
    y_pri_pred = pri_eval.predict(X_test)
    pri_acc = accuracy_score(y_pri_te, y_pri_pred)
    pri_f1_weighted = f1_score(y_pri_te, y_pri_pred, average="weighted")
    pri_f1_macro = f1_score(y_pri_te, y_pri_pred, average="macro")
    print(f"  -> Priority Accuracy:   {pri_acc * 100:.2f}%")
    print(f"  -> Priority F1-Score:   {pri_f1_weighted:.4f} (Weighted) | {pri_f1_macro:.4f} (Macro)")

    # 3. Processing Hours Regressor (Random Forest Regressor)
    print("\n[3/4] Training Processing Hours Regressor (Random Forest Regressor)...")
    time_eval = RandomForestRegressor(n_estimators=100, random_state=42, n_jobs=-1)
    time_eval.fit(X_train, y_time_tr)
    y_time_pred = time_eval.predict(X_test)
    time_mae = mean_absolute_error(y_time_te, y_time_pred)
    time_rmse = np.sqrt(mean_squared_error(y_time_te, y_time_pred))
    time_r2 = r2_score(y_time_te, y_time_pred)
    print(f"  -> Processing Hours MAE:  {time_mae:.2f} hours")
    print(f"  -> Processing Hours RMSE: {time_rmse:.2f} hours")
    print(f"  -> Processing Hours R2:   {time_r2:.4f}")

    # 4. Anomaly Detector (-1 = Anomaly, 1 = Normal)
    print("\n[4/4] Training Anomaly Detector (Balanced Logistic Regression Anomaly Classifier)...")
    anom_eval = LogisticRegression(max_iter=1000, class_weight="balanced", C=2.0)
    anom_eval.fit(X_train, y_anom_tr)
    y_anom_pred = anom_eval.predict(X_test)
    anom_acc = accuracy_score(y_anom_te, y_anom_pred)
    anom_f1_macro = f1_score(y_anom_te, y_anom_pred, average="macro")
    anom_f1_binary = f1_score(y_anom_te, y_anom_pred, pos_label=-1)
    anom_prec = precision_score(y_anom_te, y_anom_pred, pos_label=-1)
    anom_rec = recall_score(y_anom_te, y_anom_pred, pos_label=-1)
    print(f"  -> Anomaly Detection Accuracy: {anom_acc * 100:.2f}%")
    print(f"  -> Anomaly Detection F1-Score: {anom_f1_macro:.4f} (Macro) | {anom_f1_binary:.4f} (Anomaly Class)")
    print(f"  -> Anomaly Precision / Recall: {anom_prec:.4f} / {anom_rec:.4f}")

    print("\n" + "=" * 85)
    print("STEP 4: TRAINING FINAL PRODUCTION MODELS & SERIALIZING ARTIFACTS")
    print("=" * 85)

    # Train final models on complete 10,000-row dataset for production serving
    cat_final = LogisticRegression(max_iter=1000, class_weight="balanced", C=2.0).fit(X, df["category"])
    pri_final = LogisticRegression(max_iter=1000, class_weight="balanced", C=2.0).fit(X, df["priority"])
    time_final = RandomForestRegressor(n_estimators=100, random_state=42, n_jobs=-1).fit(X, df["processing_hours"])
    anom_final = LogisticRegression(max_iter=1000, class_weight="balanced", C=2.0).fit(X, y_anom_encoded)

    cat_path = os.path.join(models_dir, "category_model.pkl")
    pri_path = os.path.join(models_dir, "priority_model.pkl")
    time_path = os.path.join(models_dir, "time_model.pkl")
    anom_path = os.path.join(models_dir, "anomaly_model.pkl")
    tfidf_path = os.path.join(models_dir, "tfidf_vectorizer.pkl")
    word_tfidf_path = os.path.join(models_dir, "word_tfidf.pkl")
    char_tfidf_path = os.path.join(models_dir, "char_tfidf.pkl")

    joblib.dump(cat_final, cat_path)
    joblib.dump(pri_final, pri_path)
    joblib.dump(time_final, time_path)
    joblib.dump(anom_final, anom_path)
    joblib.dump(vectorizers, tfidf_path)
    joblib.dump(vectorizers["word"], word_tfidf_path)
    joblib.dump(vectorizers["char"], char_tfidf_path)

    print(f"  [x] Saved Category Model:       {cat_path}")
    print(f"  [x] Saved Priority Model:       {pri_path}")
    print(f"  [x] Saved Estimated Time Model: {time_path}")
    print(f"  [x] Saved Anomaly Model:        {anom_path}")
    print(f"  [x] Saved Dual TF-IDF Bundle:   {tfidf_path}")
    print(f"  [x] Saved Word TF-IDF:          {word_tfidf_path}")
    print(f"  [x] Saved Char-WB TF-IDF:       {char_tfidf_path}")

    print("\n" + "=" * 85)
    print("PRODUCTION MODEL EVALUATION SUMMARY")
    print("=" * 85)
    print(f"{'Model Component':<30} | {'Primary Metric':<16} | {'Value':<10} | {'Secondary Metric':<18} | {'Value':<10}")
    print("-" * 92)
    print(f"{'Category Classifier (LR)':<30} | {'Accuracy':<16} | {cat_acc*100:>8.2f}% | {'F1-Score (Weighted)':<18} | {cat_f1_weighted:>10.4f}")
    print(f"{'Priority Classifier (LR)':<30} | {'Accuracy':<16} | {pri_acc*100:>8.2f}% | {'F1-Score (Weighted)':<18} | {pri_f1_weighted:>10.4f}")
    print(f"{'Resolution Time (RF Regressor)':<30} | {'MAE':<16} | {time_mae:>8.2f}h | {'R2 Score':<18} | {time_r2:>10.4f}")
    print(f"{'Anomaly Detector (Balanced LR)':<30} | {'Accuracy':<16} | {anom_acc*100:>8.2f}% | {'F1-Score (Anomaly)':<18} | {anom_f1_binary:>10.4f}")
    print("=" * 85)

if __name__ == "__main__":
    train_all_models()
