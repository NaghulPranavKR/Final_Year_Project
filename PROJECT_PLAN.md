# Intelligent Enterprise Workflow Automation using Data Science and Multi-Agent AI

## 1. Project Title
**Intelligent Enterprise Workflow Automation using Data Science and Multi-Agent AI**

---

## 2. Project Goal
Employees submit enterprise requests (such as leave applications, IT support tickets, procurement/purchase requests, and general employee queries) through a modern React frontend. 

A Node.js + Express backend receives the submitted request and forwards it to a Python FastAPI machine learning service. 

The Python service executes 4 Scikit-learn models:
1. **Random Forest Classifier (Category):** Predicts request category (`IT Support`, `HR`, `Procurement`, `Helper`).
2. **Random Forest Classifier (Priority):** Predicts request priority level (`Low`, `Medium`, `High`).
3. **Random Forest Regressor (Estimated Hours):** Predicts estimated resolution time in hours.
4. **Isolation Forest (Anomaly Detection):** Detects anomalous or suspicious requests.

Based on these predictions, a Node.js Orchestrator routes the request to one of 4 rule-based agents:
- **IT Agent:** Automates resolution/routing for technical issues and hardware/software requests.
- **HR Agent:** Processes leave requests, policy questions, and employee relations workflows.
- **Procurement Agent:** Evaluates and processes purchase orders and equipment requests.
- **Helper Agent:** Handles general queries using a Groq/Grok LLM API with a reliable rule-based fallback mechanism.

All requests, predictions, agent execution logs, and statuses are persisted in a **MySQL** database and visualized on a **React + Recharts** administrative dashboard.

---

## 3. High-Level Architecture & Workflow

```mermaid
flowchart TD
    User([Employee / User]) -->|Submits Request| FE[React + Vite Frontend]
    FE -->|REST API POST| BE[Node.js + Express Backend]
    BE -->|Inference Request| ML[Python FastAPI Service]
    
    subgraph ML Service [Scikit-learn Models]
        ML --> RF_Cat[Random Forest Classifier: Category]
        ML --> RF_Pri[Random Forest Classifier: Priority]
        ML --> RF_Reg[Random Forest Regressor: Estimated Hours]
        ML --> IF_Anom[Isolation Forest: Anomaly Detection]
    end

    RF_Cat & RF_Pri & RF_Reg & IF_Anom -->|Return Predictions & Anomaly Flag| BE
    
    BE --> Orch{Node.js Orchestrator}
    
    subgraph Multi-Agent System
        Orch -->|Category: IT Support| Ag_IT[IT Agent]
        Orch -->|Category: HR| Ag_HR[HR Agent]
        Orch -->|Category: Procurement| Ag_Proc[Procurement Agent]
        Orch -->|Category: Helper| Ag_Help[Helper Agent (Groq/Grok LLM + Rule Fallback)]
    end
    
    Ag_IT & Ag_HR & Ag_Proc & Ag_Help --> DB[(MySQL Database)]
    DB -->|Fetch Analytics & Logs| BE
    BE -->|API Responses| FE
    FE --> Dash[React + Recharts Dashboard]
```

---

## 4. Folder Structure

```text
FINAL_YEAR_PROJECT/
├── PROJECT_PLAN.md
├── ml-service/             # Python + FastAPI ML Service
│   ├── data/               # Datasets (training, synthetic, preprocessed)
│   ├── models/             # Serialized trained models (.pkl / .joblib)
│   ├── app/                # FastAPI application and inference endpoints
│   └── requirements.txt
├── backend/                # Node.js + Express + Orchestrator & Agents
│   ├── config/             # DB connection, environment configuration
│   ├── controllers/        # Request handlers
│   ├── orchestrator/       # Orchestrator routing logic
│   ├── agents/             # IT, HR, Procurement, and Helper agents
│   ├── routes/             # Express API routes
│   └── package.json
└── frontend/               # React + Vite + Recharts Application
    ├── src/
    │   ├── components/     # UI components (Forms, Tables, Layout)
    │   ├── dashboard/      # Recharts visualizations & analytics
    │   └── services/       # API clients
    └── package.json
```

---

## 5. Build Order

- **Phase 1: Python Dataset & 4 ML Models**
  - Synthesize/curate realistic enterprise request dataset.
  - Train and evaluate:
    - Random Forest Classifier (Category: IT Support, HR, Procurement, Helper)
    - Random Forest Classifier (Priority: Low, Medium, High)
    - Random Forest Regressor (Estimated Hours)
    - Isolation Forest (Anomaly Detection)
  - Serialize models and wrap inside FastAPI endpoints.

- **Phase 2: MySQL Database**
  - Design relational schema for requests, predictions, agent actions, audit logs, and users.
  - Setup migrations, seed scripts, and connection pools.

- **Phase 3: Node.js Backend, Orchestrator & 4 Agents**
  - Express server setup with input validation and error handling.
  - Integration with FastAPI ML service.
  - Node.js Orchestrator implementing routing logic based on ML outputs.
  - Implement 4 Agents:
    - IT Agent (rule-based automation)
    - HR Agent (rule-based automation)
    - Procurement Agent (rule-based automation)
    - Helper Agent (Groq/Grok LLM API integration with robust rule-based fallback)

- **Phase 4: React Frontend & Dashboard**
  - Build responsive employee request submission form.
  - Build real-time analytics dashboard with Recharts (request volume by category, priority breakdown, SLA estimation vs actual, anomaly detection alerts).
  - Agent workflow execution viewer.

- **Phase 5: Integration & Testing**
  - End-to-end integration across Frontend, Backend, ML Service, and MySQL.
  - Edge cases, error handling, LLM fallback validation, and performance testing.
