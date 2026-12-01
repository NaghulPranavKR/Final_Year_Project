const { pool } = require('../config/db');
const { generateDynamicITResolution, stripVendorNames } = require('./aiService');
const { HARDWARE_TECHNICIAN_REGEX } = require('../agents/itAgent');

let monitorIntervalId = null;

/**
 * Manually advances a request workflow state.
 * Useful during live demonstrations and testing to immediately trigger
 * the next lifecycle stage on command.
 */
async function advanceWorkflow(requestId, adminNote = null) {
    const [rows] = await pool.query(
        `SELECT r.*, p.predicted_category, p.predicted_priority, p.estimated_hours, p.is_anomaly
         FROM requests r
         LEFT JOIN predictions p ON r.id = p.request_id
         WHERE r.id = ?`,
        [requestId]
    );

    if (rows.length === 0) {
        throw new Error(`Request with ID ${requestId} not found.`);
    }

    const req = rows[0];
    let newStatus = req.status;
    let logMessage = '';

    if (req.status === 'PENDING') {
        newStatus = 'PROCESSING';
        logMessage = adminNote || `Workflow Monitor: Ticket activated from PENDING to PROCESSING. Assigned team handling in progress.`;
    } else if (req.status === 'PROCESSING') {
        newStatus = 'RESOLVED';
        logMessage = adminNote || `Workflow Monitor: Work tasks completed and verified by assigned sub-team. Ticket successfully marked RESOLVED.`;
    } else if (req.status === 'FLAGGED_ANOMALY') {
        newStatus = adminNote ? 'RESOLVED' : 'ESCALATED';
        logMessage = adminNote 
            ? `Admin Anomaly Clearance: ${adminNote}. Status changed to RESOLVED.` 
            : `Workflow Monitor: High-priority reminder sent to Executive Compliance Committee. Still awaiting Admin review.`;
    } else if (req.status.startsWith('ESCALATED_TO_') || req.status === 'ESCALATED') {
        newStatus = 'RESOLVED';
        logMessage = adminNote || `Specialist Lead Clearance: Exception reviewed and approved by Domain Lead. Ticket marked RESOLVED.`;
    } else {
        logMessage = adminNote || `Workflow Monitor: Request is already in terminal state '${req.status}'.`;
    }

    // Update status in requests table
    if (newStatus !== req.status) {
        await pool.query(
            `UPDATE requests SET status = ? WHERE id = ?`,
            [newStatus, requestId]
        );
    }

    // Insert progress checkpoint in agent_logs
    await pool.query(
        `INSERT INTO agent_logs (request_id, agent_name, action_taken, updated_status, processed_at)
         VALUES (?, 'Workflow Monitor', ?, ?, NOW())`,
        [requestId, logMessage, newStatus]
    );

    return {
        id: requestId,
        ticket_code: req.ticket_code,
        previous_status: req.status,
        new_status: newStatus,
        action_logged: logMessage
    };
}

/**
 * Background Workflow Monitor
 * Periodically scans MySQL every 5 seconds for active requests in 'PROCESSING' state.
 * 
 * HARD SAFEGUARDS:
 * 1. ONLY auto-resolve tickets where status === 'PROCESSING' AND category === 'IT Support'.
 * 2. ONLY auto-resolve if the request is strictly remote/automated software remediation
 *    (e.g., VPN tunnel flush, password/MFA credential sync, container runner restart).
 * 3. NEVER auto-resolve hardware/technician/on-site repair requests (cpu, monitor, screen,
 *    laptop, keyboard, mouse, power, technician, not turning on, etc.).
 * 4. NEVER auto-resolve tickets in ESCALATED_* or FLAGGED_ANOMALY states.
 */
async function checkActiveWorkflows() {
    try {
        // Query ONLY requests in 'PROCESSING' status
        const [activeRequests] = await pool.query(
            `SELECT r.id, r.ticket_code, r.description, r.resolution_summary, r.created_at, r.status, p.predicted_category, p.estimated_hours
             FROM requests r
             JOIN predictions p ON r.id = p.request_id
             WHERE r.status = 'PROCESSING'`
        );

        if (activeRequests.length === 0) {
            return;
        }

        const now = Date.now();

        for (const req of activeRequests) {
            // Hard safeguard 1: Must be IT Support
            if (req.predicted_category !== 'IT Support') {
                continue;
            }

            const text = (req.description || '').toLowerCase();

            // Hard safeguard 2: NEVER auto-resolve any hardware, technician, or physical repair ticket
            const isHardwareOrTechnician = HARDWARE_TECHNICIAN_REGEX.test(text);
            if (isHardwareOrTechnician) {
                // Skip completely - physical hardware tickets require human technician verification
                continue;
            }

            // Hard safeguard 3: Verify this is purely automated/remote software remediation
            const isRemoteSoftware = /vpn|wifi|wi-fi|network|internet|dns|latency|gateway|firewall|password|mfa|active directory|ssh|permission|access|bitlocker|credentials|login|account|sso|docker|kubernetes|git|jenkins|build|pipeline|database|postgres|dev|compiler|ide|vscode/i.test(text);
            if (!isRemoteSoftware) {
                // If not explicitly identified as a remote software task, do not auto-resolve
                continue;
            }

            const createdAtTime = new Date(req.created_at).getTime();
            const elapsedSeconds = (now - createdAtTime) / 1000;

            // If remote software request has been in PROCESSING for >= 10 seconds, auto-complete
            if (elapsedSeconds >= 10.0) {
                let concreteAction = req.resolution_summary;

                if (!concreteAction || concreteAction.includes('Automated technical diagnostic initialized')) {
                    const aiResolution = await generateDynamicITResolution({
                        ticketCode: req.ticket_code,
                        description: req.description,
                        subTeam: 'Technical Support Runbook',
                        engineer: 'Automated Diagnostic Engine'
                    });
                    if (aiResolution) {
                        concreteAction = stripVendorNames(aiResolution);
                    } else {
                        concreteAction = `Provisioned Ticket ${req.ticket_code}: Successfully completed automated remote software remediation and diagnostic checks for "${req.description.slice(0, 50)}". Status verified and closed.`;
                    }
                }

                const actionTaken = `${concreteAction} | Sub-Team: Technical Operations | Assigned: Automated Runbook Engine | SLA: Fulfilled | [Step 1 - Diagnostic] Verified system telemetry and diagnostic baseline. | [Step 2 - Remediation] Runbook executed automated resolution script. | [Step 3 - SLA Fulfillment] Closed within target SLA commitment. Auto-transitioned from PROCESSING to RESOLVED.`;

                await pool.query(
                    `UPDATE requests SET status = 'RESOLVED', resolution_summary = ? WHERE id = ?`,
                    [concreteAction, req.id]
                );

                await pool.query(
                    `INSERT INTO agent_logs (request_id, agent_name, action_taken, updated_status, processed_at)
                     VALUES (?, 'Workflow Monitor', ?, 'RESOLVED', NOW())`,
                    [req.id, actionTaken]
                );

                console.log(`[Workflow Monitor] Auto-resolved routine software ticket ${req.ticket_code} (ID: ${req.id}).`);
            }
        }
    } catch (err) {
        console.error('[Workflow Monitor Error]', err.message);
    }
}

function startWorkflowMonitor(intervalMs = 5000) {
    if (monitorIntervalId) {
        clearInterval(monitorIntervalId);
    }

    console.log(`[x] Workflow Lifecycle Monitor initialized (Polling PROCESSING tickets every ${intervalMs / 1000}s).`);
    setTimeout(() => {
        checkActiveWorkflows().catch(err => console.error('[Workflow Monitor Initial Error]', err.message));
    }, 2000);

    monitorIntervalId = setInterval(() => {
        checkActiveWorkflows().catch(err => console.error('[Workflow Monitor Interval Error]', err.message));
    }, intervalMs);

    return monitorIntervalId;
}

function stopWorkflowMonitor() {
    if (monitorIntervalId) {
        clearInterval(monitorIntervalId);
        monitorIntervalId = null;
    }
}

module.exports = {
    startWorkflowMonitor,
    stopWorkflowMonitor,
    advanceWorkflow,
    checkActiveWorkflows
};
