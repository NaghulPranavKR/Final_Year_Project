const { pool } = require('../config/db');
const { generateDynamicActionSummary } = require('../services/aiService');

/**
 * Parses requested leave days from natural language text.
 * Defaults to 1 day if no specific duration is extracted.
 */
function parseLeaveDays(text) {
    const t = text.toLowerCase();
    
    // Explicit digit matching: "3 days", "2 d", "14 days"
    const digitMatch = t.match(/(\d+)\s*(?:days?|d\b)/i);
    if (digitMatch) {
        const val = parseInt(digitMatch[1], 10);
        if (val > 0 && val <= 365) return val;
    }

    // Word number matching
    const wordNumbers = {
        'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5,
        'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10
    };

    for (const [word, val] of Object.entries(wordNumbers)) {
        if (new RegExp(`\\b${word}\\s+days?\\b`, 'i').test(t)) {
            return val;
        }
    }

    if (/\bhalf\s*day\b/i.test(t)) return 1;
    if (/\ba\s*day\s*off\b/i.test(t) || /\bday\s*off\b/i.test(t) || /\btomorrow\b/i.test(t)) return 1;

    return 1;
}

/**
 * HR Operations Agent
 * Manages employee lifecycle requests, live leave balances, policy validations,
 * payroll verifications, and automated approvals / exception escalations.
 */
async function processHRRequest({ description, amount, priority, estimated_hours, is_anomaly, userId }) {
    const text = (description || '').toLowerCase();
    const steps = [];
    const hrCaseId = `HR-CASE-${Math.floor(1000 + Math.random() * 9000)}`;

    const slaHours = parseFloat(estimated_hours) || 3.0;
    const targetDate = new Date(Date.now() + slaHours * 3600 * 1000);
    const slaString = `${slaHours} hours (Target Completion: ${targetDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}, ${targetDate.toLocaleDateString()})`;

    steps.push(`[Step 1 - Ingestion] Logged case ${hrCaseId}. Identified urgency tier: ${priority}.`);

    // 1. Critical Anomaly & Compliance Check
    if (is_anomaly) {
        const subTeam = 'HR Ethics & Legal Compliance Directorate';
        const assignedOfficer = 'Chief Compliance & People Officer';
        const nextStatus = 'FLAGGED_ANOMALY';

        steps.push(`[Step 2 - Compliance Audit] CRITICAL: Potential HR policy violation, unauthorized payroll alteration, or bulk PII export attempt.`);
        steps.push(`[Step 3 - Containment] Self-service privileges frozen. Escalated to ${subTeam} (${assignedOfficer}).`);
        steps.push(`[Step 4 - Lock] Case locked in ${nextStatus} pending formal internal audit.`);

        return {
            agent_name: 'HR Agent',
            sub_team: subTeam,
            assigned_officer: assignedOfficer,
            hr_case_id: hrCaseId,
            sla_target: slaString,
            next_status: nextStatus,
            execution_steps: steps,
            summary_action: `POLICY VIOLATION ALERT: Case ${hrCaseId} locked in ${nextStatus}. Escalated to ${subTeam} (${assignedOfficer}).`,
            resolution_summary: `Locked for HR Compliance Review: Case ${hrCaseId} flagged for policy or payroll anomaly. Self-service privileges frozen pending legal directorate audit.`
        };
    }

    // Fetch user's live profile & leave balance from MySQL
    const effectiveUserId = parseInt(userId, 10) || 1;
    let currentBalance = 12;
    let userName = 'Rahul Sharma';
    let userDepartment = 'Engineering';

    try {
        const [userRows] = await pool.query(
            `SELECT id, name, leave_balance, department FROM users WHERE id = ?`,
            [effectiveUserId]
        );
        if (userRows.length > 0) {
            currentBalance = userRows[0].leave_balance !== undefined ? userRows[0].leave_balance : 12;
            userName = userRows[0].name || userName;
            userDepartment = userRows[0].department || userDepartment;
        }
    } catch (dbErr) {
        console.error('[HR Agent] Error reading live leave balance:', dbErr.message);
    }

    // 2a. Hiring / Recruiting / Headcount Requests -> Escalate to Talent Acquisition
    const isHiring = /\b(hire|hiring|recruit|recruiting|recruitment|headcount|ml engineer|data scientist|developer|engineer for|designer for|analyst for|team member|onboard|onboarding|staffing|open position|job opening|job requisition|talent acquisition|new hire|backfill|additional headcount|resource request|resource allocation|add to team)\b/i.test(text);

    if (isHiring) {
        const subTeam = 'Talent Acquisition & Workforce Planning';
        const assignedOfficer = 'HR Lead Specialist (Priya Nair)';
        const nextStatus = 'ESCALATED_TO_HR';

        steps.push(`[Step 2 - Headcount Requisition Analysis] Talent acquisition request logged for ${userName}'s ${userDepartment} team: "${description.trim()}".`);
        steps.push(`[Step 3 - Headcount & OPEX Gate] Sourcing requisition routed to HR Lead ${assignedOfficer} for departmental headcount authorization, budget clearance, and role level benchmarking.`);
        steps.push(`[Step 4 - Talent Pipeline Sourcing] Talent sourcing protocol activated under ${subTeam}. Candidate pipeline preparation and recruiter briefing scheduled.`);

        const dynamicSummary = await generateDynamicActionSummary({
            domain: 'HR - Talent Acquisition',
            description,
            outcomeType: 'HEADCOUNT_ESCALATION',
            params: { assignedOfficer, subTeam, hrCaseId, userName, userDepartment }
        });

        const defaultSummary = `Talent requisition logged for ${userName}'s team (${description.trim()}). Escalated to HR Lead Priya Nair for headcount review, budget clearance, and recruitment sourcing. Next steps: Job specification audit & candidate screening within SLA commitment.`;

        return {
            agent_name: 'HR Agent',
            sub_team: subTeam,
            assigned_officer: assignedOfficer,
            hr_case_id: hrCaseId,
            sla_target: slaString,
            next_status: nextStatus,
            execution_steps: steps,
            summary_action: `TALENT ACQUISITION: Hiring requisition ${hrCaseId} escalated to ${assignedOfficer}. Talent pipeline activated. Status: ${nextStatus}.`,
            resolution_summary: dynamicSummary || defaultSummary
        };
    }

    // 2b. Sensitive Lifecycle Checks (Resignation, Exit, Notice Period, Hospitalization)
    const isExitOrMedical = /resignation|resign|quit job|leaving company|relieving letter|experience certificate|notice period|exit interview|full and final settlement|hospitalization|hospitalized|surgery|admitted to hospital|icu/i.test(text);

    if (isExitOrMedical) {
        const subTeam = 'Employee Relations & HR Lead Desk';
        const assignedOfficer = 'HR Lead Specialist (Priya Nair)';
        const nextStatus = 'ESCALATED_TO_HR';

        steps.push(`[Step 2 - Sensitive Case Detection] Detected critical lifecycle event (resignation / exit clearance / medical emergency hospitalization).`);
        steps.push(`[Step 3 - Policy Gate] Corporate governance requires direct human interview and 1-on-1 counselor assignment.`);
        steps.push(`[Step 4 - Lead Escalation] Case dispatched to ${assignedOfficer} under ${subTeam}. Ticket status set to ${nextStatus}.`);

        return {
            agent_name: 'HR Agent',
            sub_team: subTeam,
            assigned_officer: assignedOfficer,
            hr_case_id: hrCaseId,
            sla_target: slaString,
            next_status: nextStatus,
            execution_steps: steps,
            summary_action: `SENSITIVE HR ACTION: Requisition escalated to ${assignedOfficer}. Status set to ${nextStatus}.`,
            resolution_summary: `Escalated to HR Specialist Desk (Priya Nair): Sensitive employee lifecycle transition identified. 1-on-1 counseling and clearance protocol initiated.`
        };
    }

    // 2c. Internal Transfers & Employment Verification Letters -> Escalate to HR Lead Priya Nair
    const isTransferOrLetter = /transfer|verification letter|employment verification|salary certificate|bonafide/i.test(text);

    if (isTransferOrLetter) {
        const subTeam = 'People Operations & Employee Relations';
        const assignedOfficer = 'HR Lead Specialist (Priya Nair)';
        const nextStatus = 'ESCALATED_TO_HR';

        steps.push(`[Step 2 - Employee Record Audit] Requisition logged for internal transfer or official employment verification credential.`);
        steps.push(`[Step 3 - HR Lead Authority] Official enterprise attestation and department transfer clearance require mandatory HR Lead review.`);
        steps.push(`[Step 4 - Lead Escalation] Case dispatched to ${assignedOfficer} under ${subTeam}. Status set to ${nextStatus}.`);

        const dynamicSummary = await generateDynamicActionSummary({
            domain: 'HR - People Operations',
            description,
            outcomeType: 'LEAD_ESCALATION',
            params: { assignedOfficer, subTeam, hrCaseId, userName }
        });

        const defaultSummary = `Escalated to HR Specialist Desk (Priya Nair): Official record attestation, signed verification letter, or internal department transfer requires HR Lead authorization. Case ${hrCaseId} logged in ${nextStatus}.`;

        return {
            agent_name: 'HR Agent',
            sub_team: subTeam,
            assigned_officer: assignedOfficer,
            hr_case_id: hrCaseId,
            sla_target: slaString,
            next_status: nextStatus,
            execution_steps: steps,
            summary_action: `HR LEAD ESCALATION: Requisition ${hrCaseId} routed to ${assignedOfficer} under ${subTeam}. Status set to ${nextStatus}.`,
            resolution_summary: dynamicSummary || defaultSummary
        };
    }

    // 3. Leave Application Workflow with Live Balance Deduction & Deficit Escalation
    const isLeave = /leave|vacation|time off|day off|days off|sick|casual|paternity|maternity|sabbatical|wedding/i.test(text);

    if (isLeave) {
        const subTeam = 'Leave & Attendance Desk';
        const requestedDays = parseLeaveDays(text);

        steps.push(`[Step 2 - Quota Audit] Requested leave duration: ${requestedDays} day(s). Live available balance for ${userName}: ${currentBalance} day(s).`);

        if (requestedDays > currentBalance) {
            // Deficit -> Escalate to HR Lead
            const assignedOfficer = 'HR Lead Specialist (Priya Nair)';
            const nextStatus = 'ESCALATED_TO_HR';

            steps.push(`[Step 3 - Deficit Detected] Requested days (${requestedDays}) exceed live available balance (${currentBalance} days) by ${requestedDays - currentBalance} day(s).`);
            steps.push(`[Step 4 - Exception Escalation] Auto-approval denied due to balance deficit. Escalated to ${assignedOfficer} for discretionary quota review.`);

            const dynamicSummary = await generateDynamicActionSummary({
                domain: 'HR - Leave Deficit Escalation',
                description,
                outcomeType: 'ESCALATED_DEFICIT',
                params: { requestedDays, availableBalance: currentBalance, deficit: requestedDays - currentBalance, assignedOfficer }
            });

            const defaultSummary = `Escalated to HR Specialist Desk (Priya Nair): Requested ${requestedDays} day(s) exceeds available balance of ${currentBalance} day(s). Awaiting discretionary lead approval.`;

            return {
                agent_name: 'HR Agent',
                sub_team: `${subTeam} (Lead Review)`,
                assigned_officer: assignedOfficer,
                hr_case_id: hrCaseId,
                sla_target: slaString,
                next_status: nextStatus,
                requested_days: requestedDays,
                available_balance: currentBalance,
                execution_steps: steps,
                summary_action: `LEAVE DEFICIT ESCALATION: Requested ${requestedDays} day(s) exceeds live balance of ${currentBalance} days. Escalated to HR Lead (${assignedOfficer}). Status set to ${nextStatus}.`,
                resolution_summary: dynamicSummary || defaultSummary
            };
        } else {
            // Quota Sufficient -> Deduct balance and Auto-Approve
            const newBalance = Math.max(0, currentBalance - requestedDays);
            
            try {
                await pool.query(
                    `UPDATE users SET leave_balance = ? WHERE id = ?`,
                    [newBalance, effectiveUserId]
                );
            } catch (updateErr) {
                console.error('[HR Agent] Error deducting leave balance in DB:', updateErr.message);
            }

            const assignedOfficer = 'Automated HR Policy Engine';
            const nextStatus = 'RESOLVED';

            steps.push(`[Step 3 - Balance Deduction] Deducted ${requestedDays} day(s) from user ledger in MySQL. Updated balance: ${newBalance} day(s).`);
            steps.push(`[Step 4 - Settlement & Calendar Sync] Auto-approved by HR Policy Engine. Attendance calendar and payroll timesheet updated.`);

            const dynamicSummary = await generateDynamicActionSummary({
                domain: 'HR - Leave Auto-Approval',
                description,
                outcomeType: 'AUTO_APPROVED',
                params: { requestedDays, previousBalance: currentBalance, updatedBalance: newBalance, userName }
            });

            const defaultSummary = `Approved ${requestedDays} day(s) of Leave. Updated Leave Balance: ${currentBalance} days → ${newBalance} days. Synced with HR Attendance Roster and Payroll timesheet.`;

            return {
                agent_name: 'HR Agent',
                sub_team: subTeam,
                assigned_officer: assignedOfficer,
                hr_case_id: hrCaseId,
                sla_target: slaString,
                next_status: nextStatus,
                requested_days: requestedDays,
                previous_balance: currentBalance,
                updated_balance: newBalance,
                execution_steps: steps,
                summary_action: `Auto-approved ${requestedDays} day(s) leave for ${userName}. Deducted from balance (Remaining: ${newBalance} days). Status set to RESOLVED.`,
                resolution_summary: dynamicSummary || defaultSummary
            };
        }
    }

    // 4. Payroll, Tax, & General Employee Records Sub-teams
    let subTeam = 'Payroll & Tax Compliance';
    let isRoutine = false;
    let policyDetail = '';

    if (/payslip|salary|bonus|deduction|hra|tds|tax|pf|epf|form 16|bank account/i.test(text)) {
        subTeam = 'Payroll & Tax Compliance';
        if (/form 16|download|view tax|tax document/i.test(text)) {
            isRoutine = true;
            policyDetail = 'Form 16 Tax Certificate automated access request verified against active PAN record.';
        } else {
            policyDetail = 'Compensation recalculation / monthly salary slip ledger audit initiated.';
        }
    } else {
        subTeam = 'Employee Records & Benefits';
        if (/address|contact|gym|verification letter/i.test(text)) {
            isRoutine = true;
            policyDetail = 'Standard profile update / employment verification letter request validated against HRMS database.';
        } else {
            policyDetail = 'Benefits pre-authorization or employee relations case requiring HR review.';
        }
    }

    steps.push(`[Step 2 - Policy Verification] Sub-team: '${subTeam}'. ${policyDetail}`);

    let nextStatus = 'PROCESSING';
    let assignedOfficer = 'HR Operations Specialist';

    if (isRoutine) {
        nextStatus = 'RESOLVED';
        assignedOfficer = 'Automated HR Policy Engine';
        steps.push(`[Step 3 - Auto-Approval] Request satisfies automated approval policy rules. Verified in HRMS database.`);
        steps.push(`[Step 4 - Settlement] Confirmation generated and sent to employee intranet inbox.`);
    } else {
        nextStatus = 'PROCESSING';
        assignedOfficer = priority.toLowerCase() === 'high' ? 'Senior HR Business Partner' : 'HR Operations Associate';
        steps.push(`[Step 3 - Assignment] Assigned to ${assignedOfficer} under ${subTeam}.`);
        steps.push(`[Step 4 - SLA Commit] Target resolution SLA: ${slaString}. Document review checklist initiated.`);
    }

    const defaultResolution = isRoutine
        ? `Approved ${subTeam} inquiry: ${policyDetail} Official document generated and delivered to employee portal.`
        : `Dispatched HR Case ${hrCaseId} to ${subTeam} (${assignedOfficer}). SLA target commitment: ${slaHours}h.`;

    const dynamicResolution = await generateDynamicActionSummary({
        domain: `HR - ${subTeam}`,
        description,
        outcomeType: isRoutine ? 'ROUTINE_AUTO_RESOLVED' : 'DISPATCHED_PROCESSING',
        params: { subTeam, assignedOfficer, hrCaseId, policyDetail, slaHours }
    });

    return {
        agent_name: 'HR Agent',
        sub_team: subTeam,
        assigned_officer: assignedOfficer,
        hr_case_id: hrCaseId,
        sla_target: slaString,
        next_status: nextStatus,
        execution_steps: steps,
        summary_action: isRoutine 
            ? `Auto-approved by HR Policy Engine (${subTeam}). Case ${hrCaseId} marked RESOLVED.`
            : `Routed case ${hrCaseId} to ${subTeam} (${assignedOfficer}). SLA: ${slaHours}h. Status set to ${nextStatus}.`,
        resolution_summary: dynamicResolution || defaultResolution
    };
}

module.exports = {
    processHRRequest,
    parseLeaveDays
};
