const { pool } = require('../config/db');
const { generateDynamicActionSummary, callGroqChat, stripVendorNames } = require('../services/aiService');

/**
 * Standard Corporate Procurement Rate-Card (INR per unit)
 */
const CORPORATE_RATE_CARD = {
    laptop: { unitPrice: 75000, label: 'Developer Laptop' },
    macbook: { unitPrice: 85000, label: 'Apple MacBook Pro' },
    thinkpad: { unitPrice: 75000, label: 'Lenovo ThinkPad Workstation' },
    computer: { unitPrice: 65000, label: 'Desktop Workstation' },
    desktop: { unitPrice: 65000, label: 'Desktop PC' },
    workstation: { unitPrice: 75000, label: 'High-Performance Workstation' },
    monitor: { unitPrice: 22000, label: 'UltraSharp 4K Monitor' },
    display: { unitPrice: 22000, label: 'External Display' },
    screen: { unitPrice: 20000, label: 'External Screen' },
    license: { unitPrice: 15000, label: 'Software / SaaS Enterprise License' },
    software: { unitPrice: 15000, label: 'Software License' },
    server: { unitPrice: 50000, label: 'Dedicated Cloud Server Instance' },
    chair: { unitPrice: 18000, label: 'Ergonomic Office Chair' },
    desk: { unitPrice: 20000, label: 'Motorized Standing Desk' },
    headset: { unitPrice: 5000, label: 'Noise-Cancelling Headset' },
    headphones: { unitPrice: 5000, label: 'Headphones' },
    keyboard: { unitPrice: 3500, label: 'Wireless Ergonomic Keyboard' },
    mouse: { unitPrice: 2500, label: 'Wireless Precision Mouse' },
    dock: { unitPrice: 8000, label: 'Universal Thunderbolt Dock' }
};

/**
 * Word numbers dictionary for natural language parsing
 */
const WORD_NUMBERS = {
    'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5,
    'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10,
    'eleven': 11, 'twelve': 12, 'fifteen': 15, 'twenty': 20,
    'twenty-five': 25, 'thirty': 30, 'forty': 40, 'fifty': 50,
    'hundred': 100
};

/**
 * Extracts item and quantity from text, calculating rate-card estimate
 */
function estimateProcurementValue(text) {
    const t = String(text || '').toLowerCase();
    
    let matchedItemKey = null;
    let matchedItemInfo = null;
    
    for (const [key, info] of Object.entries(CORPORATE_RATE_CARD)) {
        const regex = new RegExp(`\\b${key}s?\\b`, 'i');
        if (regex.test(t)) {
            matchedItemKey = key;
            matchedItemInfo = info;
            break;
        }
    }
    
    if (!matchedItemInfo) {
        return null;
    }
    
    let quantity = 1;
    // Check patterns like: "order of 20", "purchase of 15", "buying 10", "20 new laptops"
    const orderDigitMatch = t.match(/(?:order\s+of|purchase\s+of|buying|procuring|need)\s+(\d+)/i);
    const digitBeforeItemMatch = t.match(/(\d+)\s*(?:new\s+|refurbished\s+|additional\s+)?([a-z]+)/i);
    
    if (orderDigitMatch) {
        quantity = parseInt(orderDigitMatch[1], 10);
    } else if (digitBeforeItemMatch) {
        const val = parseInt(digitBeforeItemMatch[1], 10);
        if (val > 0 && val < 10000) {
            quantity = val;
        }
    } else {
        for (const [word, num] of Object.entries(WORD_NUMBERS)) {
            const wordRegex = new RegExp(`\\b${word}\\s+(?:new\s+|additional\s+)?(?:${matchedItemKey}s?)\\b`, 'i');
            const orderWordRegex = new RegExp(`(?:order\s+of|purchase\s+of)\\s+\\b${word}\\b`, 'i');
            if (wordRegex.test(t) || orderWordRegex.test(t)) {
                quantity = num;
                break;
            }
        }
    }
    
    return {
        itemKey: matchedItemKey,
        itemLabel: matchedItemInfo.label,
        unitPrice: matchedItemInfo.unitPrice,
        quantity,
        totalEstimated: quantity * matchedItemInfo.unitPrice
    };
}

/**
 * Procurement & Vendor Management Agent
 * Validates live departmental OPEX budgets, evaluates high-value risk thresholds,
 * estimates corporate rate-card pricing for unpriced or bulk orders,
 * generates Purchase Orders, and escalates budget deficits or unpriced orders.
 */
async function processProcurementRequest({ requestId, description, amount, priority, estimated_hours, is_anomaly, userId }) {
    let numAmount = parseFloat(amount) || 0.0;
    const steps = [];
    const poReference = `PO-2026-${Math.floor(1000 + Math.random() * 9000)}`;

    const slaHours = parseFloat(estimated_hours) || 14.0;
    const targetDate = new Date(Date.now() + slaHours * 3600 * 1000);
    const slaString = `${slaHours} hours (Target Completion: ${targetDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}, ${targetDate.toLocaleDateString()})`;

    // 1. Fetch user department & live departmental OPEX budget
    const effectiveUserId = parseInt(userId, 10) || 1;
    let deptName = 'Engineering';
    let opexBudget = 500000.00;

    try {
        const [userRows] = await pool.query(
            `SELECT department FROM users WHERE id = ?`,
            [effectiveUserId]
        );
        if (userRows.length > 0 && userRows[0].department) {
            deptName = userRows[0].department;
        }

        const [deptRows] = await pool.query(
            `SELECT name, opex_budget FROM departments WHERE name = ?`,
            [deptName]
        );
        if (deptRows.length > 0) {
            opexBudget = parseFloat(deptRows[0].opex_budget);
        }
    } catch (dbErr) {
        console.error('[Procurement Agent] Error fetching OPEX budget:', dbErr.message);
    }

    // 2. Rate-Card Valuation & Price Audit
    const hasExplicitAmount = numAmount > 0;
    const rateCardEstimate = estimateProcurementValue(description);

    let effectiveAmount = numAmount;
    let isRateCardEstimated = false;

    if (!hasExplicitAmount && rateCardEstimate) {
        effectiveAmount = rateCardEstimate.totalEstimated;
        isRateCardEstimated = true;

        // Sync realistic estimated cost to database
        if (requestId) {
            try {
                await pool.query(
                    `UPDATE requests SET amount = ? WHERE id = ?`,
                    [effectiveAmount, requestId]
                );
            } catch (dbErr) {
                console.warn('[Procurement Agent] Failed to update estimated amount in DB:', dbErr.message);
            }
        }
    }

    steps.push(`[Step 1 - Ingestion] Procurement requisition received. ${hasExplicitAmount ? `Declared commercial value: INR ${numAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}.` : (isRateCardEstimated ? `No explicit price provided. Corporate rate-card valuation estimated at INR ${effectiveAmount.toLocaleString('en-IN')} (${rateCardEstimate.quantity}x ${rateCardEstimate.itemLabel} @ ₹${rateCardEstimate.unitPrice.toLocaleString('en-IN')}/unit).` : `Declared value: INR 0.00 (Unpriced commercial requisition).`)}`);

    // 3. CASE A: Completely Unpriced Order (No explicit price, no rate-card item match)
    // NEVER issue a ₹0 PO or mark RESOLVED!
    if (!hasExplicitAmount && !isRateCardEstimated) {
        const subTeam = 'Procurement & Sourcing Lead Desk';
        const assignedOfficer = 'Procurement Lead (Meera Krishnan)';
        const nextStatus = 'ESCALATED_TO_PROCUREMENT';

        steps.push(`[Step 2 - Pricing Audit] Missing commercial unit price or quotation.`);
        steps.push(`[Step 3 - Auto-Approval Halted] Purchase orders cannot be issued for ₹0.00 without verified pricing.`);
        steps.push(`[Step 4 - Lead Escalation] Requisition dispatched to ${assignedOfficer} under ${subTeam} for commercial vendor quote intake and specification review.`);

        const dynamicSummary = await generateDynamicActionSummary({
            domain: 'Procurement - Missing Quote',
            description,
            outcomeType: 'PO_MISSING_QUOTE',
            params: { deptName, assignedOfficer, subTeam }
        });

        const defaultSummary = `Escalated to Procurement Lead (Meera Krishnan): Requisition lacks verified item pricing or vendor quote (₹0.00 declared). Human vendor-quote evaluation and commercial specification review required prior to PO issuance.`;

        return {
            agent_name: 'Procurement Agent',
            sub_team: subTeam,
            assigned_officer: assignedOfficer,
            po_reference: 'AWAITING-VENDOR-QUOTE',
            sla_target: slaString,
            next_status: nextStatus,
            department: deptName,
            budget_available: opexBudget,
            estimated_amount: 0.0,
            execution_steps: steps,
            summary_action: `PRICING AUDIT: Unpriced order (${description.slice(0, 50)}) escalated to ${assignedOfficer}. Status set to ${nextStatus}.`,
            resolution_summary: dynamicSummary || defaultSummary
        };
    }

    // 4. CASE B: High expenditure breach (> ₹1,00,000) OR Bulk Order OR Anomaly
    const isOverLimit = effectiveAmount > 100000.0;

    if (is_anomaly || isOverLimit) {
        const subTeam = 'Capital Expenditure & Vendor Governance';
        const assignedOfficer = 'Procurement Lead (Meera Krishnan)';
        const nextStatus = is_anomaly ? 'FLAGGED_ANOMALY' : 'ESCALATED_TO_PROCUREMENT';

        if (isRateCardEstimated) {
            steps.push(`[Step 2 - Bulk Capital Audit] BULK ORDER EXPENDITURE BREACH: Estimated bulk requisition of ${rateCardEstimate.quantity} ${rateCardEstimate.itemLabel}s (INR ${effectiveAmount.toLocaleString('en-IN')}) exceeds standard approval threshold of INR 1,00,000.`);
        } else {
            steps.push(`[Step 2 - Risk Audit] EXPENDITURE BREACH ALERT: Purchase value (INR ${effectiveAmount.toLocaleString('en-IN')}) exceeds standard approval threshold of INR 1,00,000.`);
        }

        steps.push(`[Step 3 - Capital Freeze] Automated purchase authority revoked. Commercial requisition blocked from auto-approval.`);
        steps.push(`[Step 4 - Governance Escalation] Requisition escalated to ${subTeam} (${assignedOfficer}). Workflow routed to ${nextStatus}.`);

        const dynamicFreezeSummary = await generateDynamicActionSummary({
            domain: 'Procurement - Governance Freeze',
            description,
            outcomeType: isRateCardEstimated ? 'PO_BULK_BREACH' : 'PO_FROZEN',
            params: {
                amount: effectiveAmount,
                estimatedAmount: effectiveAmount,
                quantity: rateCardEstimate?.quantity,
                itemLabel: rateCardEstimate?.itemLabel,
                deptName,
                assignedOfficer,
                subTeam
            }
        });

        const defaultFreezeSummary = isRateCardEstimated
            ? `Bulk Procurement Audit Gate: Estimated bulk order of ${rateCardEstimate.quantity} ${rateCardEstimate.itemLabel}s (approx ₹${effectiveAmount.toLocaleString('en-IN')}) exceeds standard ₹1,00,000 auto-approval threshold. Commercial purchase authority frozen and routed to Procurement Lead Meera Krishnan for vendor quote verification.`
            : `Frozen for Governance Review: Amount ₹${effectiveAmount.toLocaleString('en-IN')} exceeds standard ₹1,00,000 auto-approval threshold. Requisition escalated to Procurement Lead Meera Krishnan for commercial review.`;

        return {
            agent_name: 'Procurement Agent',
            sub_team: subTeam,
            assigned_officer: assignedOfficer,
            po_reference: 'BLOCKED-PENDING-AUDIT',
            sla_target: slaString,
            next_status: nextStatus,
            department: deptName,
            budget_available: opexBudget,
            estimated_amount: effectiveAmount,
            execution_steps: steps,
            summary_action: `GOVERNANCE AUDIT GATE: Requisition of INR ${effectiveAmount.toLocaleString('en-IN')} escalated to ${assignedOfficer}. Status set to ${nextStatus}.`,
            resolution_summary: dynamicFreezeSummary || defaultFreezeSummary
        };
    }

    // 5. CASE C: Departmental OPEX Budget Overrun Check
    if (effectiveAmount > opexBudget) {
        const subTeam = 'Procurement & Sourcing Lead Desk';
        const assignedOfficer = 'Procurement Lead (Meera Krishnan)';
        const nextStatus = 'ESCALATED_TO_PROCUREMENT';

        steps.push(`[Step 2 - Budget Audit] Declared expenditure (INR ${effectiveAmount.toLocaleString('en-IN')}) exceeds available ${deptName} OPEX budget (INR ${opexBudget.toLocaleString('en-IN')}).`);
        steps.push(`[Step 3 - Capital Gate] Budget deficit of INR ${(effectiveAmount - opexBudget).toLocaleString('en-IN')} detected. Automated issuance stopped.`);
        steps.push(`[Step 4 - Lead Escalation] Requisition dispatched to ${assignedOfficer} under ${subTeam} for discretionary reallocation.`);

        return {
            agent_name: 'Procurement Agent',
            sub_team: subTeam,
            assigned_officer: assignedOfficer,
            po_reference: 'HELD-AWAITING-LEAD',
            sla_target: slaString,
            next_status: nextStatus,
            department: deptName,
            budget_available: opexBudget,
            estimated_amount: effectiveAmount,
            execution_steps: steps,
            summary_action: `BUDGET DEFICIT ESCALATION: Requisition of INR ${effectiveAmount.toLocaleString('en-IN')} exceeds ${deptName} budget of INR ${opexBudget.toLocaleString('en-IN')}. Escalated to ${assignedOfficer}. Status set to ${nextStatus}.`,
            resolution_summary: `Escalated to Procurement Specialist Desk (Meera Krishnan): Requisition of ₹${effectiveAmount.toLocaleString('en-IN')} exceeds available ${deptName} OPEX budget (₹${opexBudget.toLocaleString('en-IN')}). Awaiting discretionary budget reallocation.`
        };
    }

    // 6. CASE D: Standard Authorized Requisition (> 0, <= 1,00,000, and <= OPEX Budget)
    // ONLY in this case do we deduct from MySQL budget and auto-approve!
    const newBudget = Math.max(0, opexBudget - effectiveAmount);
    try {
        await pool.query(
            `UPDATE departments SET opex_budget = ? WHERE name = ?`,
            [newBudget, deptName]
        );
    } catch (updateErr) {
        console.error('[Procurement Agent] Error deducting OPEX budget:', updateErr.message);
    }

    const subTeam = 'Vendor & Supply Chain Team';
    const assignedOfficer = 'Automated Procurement Engine';
    const nextStatus = 'RESOLVED';

    steps.push(`[Step 2 - Budget Validation] Validated departmental capital allocation. Expenditure is within ${deptName} OPEX budget (Available: INR ${opexBudget.toLocaleString('en-IN')}).`);
    steps.push(`[Step 3 - Budget Deduction] Deducted INR ${effectiveAmount.toLocaleString('en-IN')} from ${deptName} OPEX budget in MySQL. Remaining budget: INR ${newBudget.toLocaleString('en-IN')}.`);
    steps.push(`[Step 4 - PO Generation] Generated formal vendor purchase order reference: ${poReference}.`);
    steps.push(`[Step 5 - Settlement] Dispatched to corporate rate-card suppliers. Status marked ${nextStatus}.`);

    const dynamicSummary = await generateDynamicActionSummary({
        domain: 'Procurement - PO Approved',
        description,
        outcomeType: 'PO_AUTHORIZED',
        params: { poReference, amount: effectiveAmount, deptName, previousBudget: opexBudget, remainingBudget: newBudget }
    });

    const defaultSummary = `Generated Purchase Order ${poReference} for ₹${effectiveAmount.toLocaleString('en-IN')}. Deducted from ${deptName} OPEX Budget (₹${opexBudget.toLocaleString('en-IN')} → ₹${newBudget.toLocaleString('en-IN')}) and dispatched to approved corporate vendor.`;

    return {
        agent_name: 'Procurement Agent',
        sub_team: subTeam,
        assigned_officer: assignedOfficer,
        po_reference: poReference,
        sla_target: slaString,
        next_status: nextStatus,
        department: deptName,
        previous_budget: opexBudget,
        remaining_budget: newBudget,
        estimated_amount: effectiveAmount,
        execution_steps: steps,
        summary_action: `Authorized and deducted INR ${effectiveAmount.toLocaleString('en-IN')} from ${deptName} OPEX budget. Issued ${poReference}. Status set to RESOLVED.`,
        resolution_summary: dynamicSummary || defaultSummary
    };
}

module.exports = {
    processProcurementRequest,
    estimateProcurementValue,
    CORPORATE_RATE_CARD
};
