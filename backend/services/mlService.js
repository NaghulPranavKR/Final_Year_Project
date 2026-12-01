const axios = require('axios');

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000';

/**
 * Calls Python FastAPI ML Service to get predictions:
 * - category: 'IT Support' | 'HR' | 'Procurement' | 'Helper'
 * - priority: 'Low' | 'Medium' | 'High'
 * - estimated_hours: float
 * - is_anomaly: boolean
 */
async function predictRequest(description, amount = 0.0) {
    const numAmount = parseFloat(amount) || 0.0;

    try {
        const response = await axios.post(
            `${ML_SERVICE_URL}/predict`,
            {
                description: String(description || ''),
                amount: numAmount
            },
            {
                timeout: 6000,
                headers: { 'Content-Type': 'application/json' }
            }
        );

        if (response.data && response.data.category) {
            return {
                category: response.data.category,
                priority: response.data.priority,
                estimated_hours: parseFloat(response.data.estimated_hours) || 2.0,
                is_anomaly: Boolean(response.data.is_anomaly)
            };
        }
    } catch (error) {
        console.warn(`[ML Service Warning] Unable to reach FastAPI service at ${ML_SERVICE_URL}/predict (${error.message}). Using intelligent rule fallback.`);
    }

    // High-resilience rule-based fallback in case ML Service is temporarily offline
    return fallbackRulePredict(description, numAmount);
}

function fallbackRulePredict(description, amount) {
    const text = String(description || '').toLowerCase();
    let category = 'Helper';
    let priority = 'Low';
    let estimated_hours = 2.0;
    let is_anomaly = false;

    // Anomaly detection rules
    if (amount > 100000 || /root|password|bypass|unverified|dump|unauthorized|jailbreak|exfiltrat/i.test(text)) {
        is_anomaly = true;
        priority = 'High';
        estimated_hours = 96.0;
    }

    // Category routing
    if (/screen|laptop|vpn|wifi|wi-fi|monitor|printer|docker|git|outlook|keyboard|ssh|database|mfa|bitlocker|network/i.test(text)) {
        category = 'IT Support';
        priority = /urgent|immediately|down|crash|black|client|production|error/i.test(text) ? 'High' : 'Medium';
        estimated_hours = priority === 'High' ? 1.8 : 6.0;
    } else if (/leave|off next week|sister|wedding|sick|maternity|paternity|payslip|salary|form 16|tax|epf|appraisal|resignation|bereavement/i.test(text)) {
        category = 'HR';
        priority = /harassment|posh|bereavement|salary|payslip/i.test(text) ? 'High' : 'Low';
        estimated_hours = priority === 'High' ? 4.0 : 2.5;
    } else if (/order|procure|purchase|buy|headset|chair|desk|monitors|toner|figma|datadog|licenses|supplies/i.test(text) || amount > 1000) {
        category = 'Procurement';
        priority = amount > 50000 ? 'High' : 'Medium';
        estimated_hours = 14.0;
    } else {
        category = 'Helper';
        priority = 'Low';
        estimated_hours = 1.5;
    }

    return {
        category,
        priority,
        estimated_hours,
        is_anomaly
    };
}

module.exports = {
    predictRequest
};
