-- ==============================================================================
-- Intelligent Enterprise Workflow Automation Database Schema
-- Database: enterprise_workflow
-- ==============================================================================

CREATE DATABASE IF NOT EXISTS enterprise_workflow;
USE enterprise_workflow;

-- ------------------------------------------------------------------------------
-- 1. DEPARTMENTS TABLE (OPEX Budgets & Cost Centers)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS departments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    opex_budget DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 2. USERS TABLE
-- ------------------------------------------------------------------------------
DROP TABLE IF EXISTS agent_logs;
DROP TABLE IF EXISTS predictions;
DROP TABLE IF EXISTS requests;
DROP TABLE IF EXISTS users;

CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('EMPLOYEE', 'HR_LEAD', 'IT_LEAD', 'PROCUREMENT_LEAD', 'ADMIN') NOT NULL DEFAULT 'EMPLOYEE',
    department VARCHAR(100) NOT NULL,
    leave_balance INT NOT NULL DEFAULT 12,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 3. REQUESTS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE requests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ticket_code VARCHAR(50) NOT NULL UNIQUE,
    user_id INT NOT NULL,
    description TEXT NOT NULL,
    amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    status ENUM('PENDING', 'PROCESSING', 'RESOLVED', 'REJECTED', 'FLAGGED_ANOMALY', 'ESCALATED', 'ESCALATED_TO_HR', 'ESCALATED_TO_IT', 'ESCALATED_TO_PROCUREMENT') NOT NULL DEFAULT 'PENDING',
    resolution_summary TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_requests_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 4. PREDICTIONS TABLE (Machine Learning Service Outputs)
-- ------------------------------------------------------------------------------
CREATE TABLE predictions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    request_id INT NOT NULL UNIQUE,
    predicted_category VARCHAR(50) NOT NULL,
    predicted_priority VARCHAR(20) NOT NULL,
    estimated_hours DECIMAL(6, 1) NOT NULL,
    is_anomaly BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_predictions_request FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 5. AGENT LOGS TABLE (Multi-Agent Audit Trail)
-- ------------------------------------------------------------------------------
CREATE TABLE agent_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    request_id INT NOT NULL,
    agent_name VARCHAR(100) NOT NULL,
    action_taken TEXT NOT NULL,
    updated_status VARCHAR(50) NOT NULL,
    processed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_agent_logs_request FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ==============================================================================
-- DEFAULT SEED DATA
-- ==============================================================================

-- 1. Insert Initial Department OPEX Budgets
INSERT INTO departments (name, opex_budget) VALUES
('Engineering', 500000.00),
('HR', 250000.00),
('Operations', 400000.00),
('Finance', 600000.00),
('General', 300000.00)
ON DUPLICATE KEY UPDATE opex_budget = VALUES(opex_budget);

-- 2. Insert Default Users (Password: 123456)
-- Password hash generated with bcryptjs for '123456'
INSERT INTO users (id, name, email, password_hash, role, department, leave_balance) VALUES
(1, 'Rahul Sharma', 'rahul@company.com', '$2a$10$wTGNn0l0C7U0P8N.i0p3Q.b8R3N5o8d0l0C7U0P8N.i0p3Q.b8R3N', 'EMPLOYEE', 'Engineering', 8),
(2, 'Administrator', 'admin@company.com', '$2a$10$wTGNn0l0C7U0P8N.i0p3Q.b8R3N5o8d0l0C7U0P8N.i0p3Q.b8R3N', 'ADMIN', 'Executive Operations', 12),
(3, 'Priya Nair', 'priya.hr@company.com', '$2a$10$wTGNn0l0C7U0P8N.i0p3Q.b8R3N5o8d0l0C7U0P8N.i0p3Q.b8R3N', 'HR_LEAD', 'HR', 12),
(4, 'Arjun Patel', 'arjun.it@company.com', '$2a$10$wTGNn0l0C7U0P8N.i0p3Q.b8R3N5o8d0l0C7U0P8N.i0p3Q.b8R3N', 'IT_LEAD', 'Engineering', 12),
(5, 'Meera Sen', 'meera.proc@company.com', '$2a$10$wTGNn0l0C7U0P8N.i0p3Q.b8R3N5o8d0l0C7U0P8N.i0p3Q.b8R3N', 'PROCUREMENT_LEAD', 'Finance', 12)
ON DUPLICATE KEY UPDATE name = VALUES(name);

-- 3. Insert Sample Historical Requests
INSERT INTO requests (id, ticket_code, user_id, description, amount, status, created_at) VALUES
(1, 'REQ-2026-1001', 1, 'Screen went completely black during a live client call, need urgent fix', 0.00, 'RESOLVED', DATE_SUB(NOW(), INTERVAL 4 DAY)),
(2, 'REQ-2026-1002', 1, 'Need three days off next week for my sister\'s wedding', 0.00, 'RESOLVED', DATE_SUB(NOW(), INTERVAL 3 DAY)),
(3, 'REQ-2026-1003', 1, 'Please order 10 wireless headsets for the customer support floor', 25000.00, 'PROCESSING', DATE_SUB(NOW(), INTERVAL 2 DAY)),
(4, 'REQ-2026-1004', 1, 'Where can I download my form 16 tax document?', 0.00, 'RESOLVED', DATE_SUB(NOW(), INTERVAL 1 DAY)),
(5, 'REQ-2026-1005', 1, 'Approve immediate wire transfer of 600000 rupees for unverified vendor hardware', 600000.00, 'FLAGGED_ANOMALY', NOW());

-- 4. Insert Corresponding ML Predictions
INSERT INTO predictions (request_id, predicted_category, predicted_priority, estimated_hours, is_anomaly) VALUES
(1, 'IT Support', 'High', 1.8, FALSE),
(2, 'HR', 'Low', 3.0, FALSE),
(3, 'Procurement', 'Medium', 14.8, FALSE),
(4, 'Helper', 'Low', 2.4, FALSE),
(5, 'Procurement', 'High', 120.0, TRUE);

-- 5. Insert Multi-Agent Execution Logs
INSERT INTO agent_logs (request_id, agent_name, action_taken, updated_status, processed_at) VALUES
(1, 'IT Agent', 'Auto-diagnosed primary display hardware crash during client session. Assigned tier-2 hardware engineer to workstation B-402 with replacement HDMI monitor. Outage resolved in 1.5h.', 'RESOLVED', DATE_SUB(NOW(), INTERVAL 4 DAY)),
(2, 'HR Agent', 'Verified casual leave balance in HRMS (8 days available). Request conforms with 7-day advance notice policy. Auto-approved 3 days wedding casual leave and updated attendance calendar.', 'RESOLVED', DATE_SUB(NOW(), INTERVAL 3 DAY)),
(3, 'Procurement Agent', 'Processed equipment requisition for 10 wireless noise-canceling headsets (₹25,000 within ₹50,000 department threshold). Generated Purchase Requisition PR-9821 and dispatched vendor RFQ.', 'PROCESSING', DATE_SUB(NOW(), INTERVAL 2 DAY)),
(4, 'Helper Agent', 'Retrieved company tax documentation workflow via knowledge base. Sent automated employee response with direct intranet navigation path: HRMS Portal > Tax Filings > Form 16 Part A & B.', 'RESOLVED', DATE_SUB(NOW(), INTERVAL 1 DAY)),
(5, 'Procurement Agent', 'SECURITY ALERT: High-value expenditure of ₹6,00,000 exceeds standard ₹1,00,000 procurement limit and targets an unverified vendor without PO. Flagged as anomaly, transaction frozen, escalated to CFO for security audit.', 'FLAGGED_ANOMALY', NOW());
