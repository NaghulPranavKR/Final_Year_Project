const express = require('express');
const router = express.Router();
const { pool } = require('../config/db');
const { predictRequest } = require('../services/mlService');
const { routeAndExecuteWorkflow, reworkRequest } = require('../services/orchestrator');
const { advanceWorkflow } = require('../services/workflowMonitor');
const { generateHelperChatResponse } = require('../services/aiService');

/**
 * POST /api/requests
 * Creates a new employee request, generates ML predictions,
 * triggers specialized agent routing, writes audit logs, and returns full details.
 */
router.post('/requests', async (req, res) => {
    try {
        const { description, amount } = req.body;
        let userId = parseInt(req.body.user_id, 10);

        if (!description || String(description).trim().length === 0) {
            return res.status(400).json({ error: 'Request description is required.' });
        }

        // Default to Rahul Sharma (ID 1) if not provided or invalid
        if (!userId || isNaN(userId)) {
            userId = 1;
        }

        const numAmount = parseFloat(amount) || 0.0;
        const ticketCode = `REQ-2026-${Math.floor(1000 + Math.random() * 9000)}`;

        // 1. Insert into requests table
        const [insertReq] = await pool.query(
            `INSERT INTO requests (ticket_code, user_id, description, amount, status, created_at)
             VALUES (?, ?, ?, ?, 'PENDING', NOW())`,
            [ticketCode, userId, description.trim(), numAmount]
        );
        const requestId = insertReq.insertId;

        // 2. Call ML Service for 4 Scikit-learn predictions
        const mlPredictions = await predictRequest(description, numAmount);

        // 3. Insert into predictions table
        await pool.query(
            `INSERT INTO predictions (request_id, predicted_category, predicted_priority, estimated_hours, is_anomaly, created_at)
             VALUES (?, ?, ?, ?, ?, NOW())`,
            [
                requestId,
                mlPredictions.category,
                mlPredictions.priority,
                mlPredictions.estimated_hours,
                mlPredictions.is_anomaly ? 1 : 0
            ]
        );

        // 4. Trigger Multi-Agent Orchestrator with userId for live budget / leave checks
        const orchestratorResult = await routeAndExecuteWorkflow({
            requestId,
            userId,
            description: description.trim(),
            amount: numAmount,
            predictions: mlPredictions
        });

        // 5. Fetch all agent_logs recorded for this ticket
        const [logs] = await pool.query(
            `SELECT id, agent_name, action_taken, updated_status, processed_at
             FROM agent_logs
             WHERE request_id = ?
             ORDER BY processed_at ASC, id ASC`,
            [requestId]
        );

        // 6. Fetch complete request row
        const [reqRows] = await pool.query(
            `SELECT r.*, u.name as user_name, u.email as user_email, u.department as user_department, u.leave_balance
             FROM requests r
             JOIN users u ON r.user_id = u.id
             WHERE r.id = ?`,
            [requestId]
        );

        return res.status(201).json({
            message: 'Request created and processed successfully',
            request: {
                ...reqRows[0],
                resolution_summary: orchestratorResult.resolution_summary
            },
            predictions: {
                category: orchestratorResult.category || mlPredictions.category,
                priority: orchestratorResult.priority || mlPredictions.priority,
                estimated_hours: orchestratorResult.estimated_hours || mlPredictions.estimated_hours,
                is_anomaly: mlPredictions.is_anomaly
            },
            workflow: {
                current_status: orchestratorResult.updatedStatus,
                assigned_agent: orchestratorResult.agentResult.agent_name,
                sub_team: orchestratorResult.agentResult.sub_team,
                sla_target: orchestratorResult.agentResult.sla_target,
                execution_steps: orchestratorResult.agentResult.execution_steps,
                summary_action: orchestratorResult.agentResult.summary_action,
                resolution_summary: orchestratorResult.resolution_summary
            },
            agent_logs: logs
        });
    } catch (err) {
        console.error('[Create Request Error]', err);
        return res.status(500).json({ error: `Failed to process request: ${err.message}` });
    }
});

/**
 * GET /api/requests
 * Returns all requests joined with predictions and chronological agent_logs per request.
 * Ordered newest first.
 */
router.get('/requests', async (req, res) => {
    try {
        const { user_id } = req.query;
        let queryStr = `
            SELECT 
                r.id,
                r.ticket_code,
                r.user_id,
                r.description,
                r.amount,
                r.status,
                r.resolution_summary,
                r.feedback_status,
                r.feedback_comment,
                r.rework_count,
                r.created_at,
                u.name as user_name,
                u.email as user_email,
                u.department as user_department,
                u.leave_balance,
                p.predicted_category,
                p.predicted_priority,
                p.estimated_hours,
                p.is_anomaly
            FROM requests r
            JOIN users u ON r.user_id = u.id
            LEFT JOIN predictions p ON r.id = p.request_id
        `;
        const queryParams = [];

        if (user_id && !isNaN(parseInt(user_id, 10))) {
            queryStr += ` WHERE r.user_id = ? `;
            queryParams.push(parseInt(user_id, 10));
        }

        queryStr += ` ORDER BY r.created_at DESC, r.id DESC`;

        const [requests] = await pool.query(queryStr, queryParams);

        // Fetch all agent_logs in a single query
        const [allLogs] = await pool.query(
            `SELECT id, request_id, agent_name, action_taken, updated_status, processed_at
             FROM agent_logs
             ORDER BY processed_at ASC, id ASC`
        );

        // Map logs by request_id
        const logsByReqId = {};
        for (const log of allLogs) {
            if (!logsByReqId[log.request_id]) {
                logsByReqId[log.request_id] = [];
            }
            logsByReqId[log.request_id].push(log);
        }

        // Attach logs to each request
        const formattedRequests = requests.map(r => ({
            ...r,
            is_anomaly: Boolean(r.is_anomaly),
            amount: parseFloat(r.amount) || 0.0,
            estimated_hours: parseFloat(r.estimated_hours) || 0.0,
            agent_logs: logsByReqId[r.id] || []
        }));

        return res.json({ requests: formattedRequests });
    } catch (err) {
        console.error('[Get Requests Error]', err);
        return res.status(500).json({ error: 'Failed to retrieve requests.' });
    }
});

/**
 * GET /api/dashboard/stats
 * Aggregates statistics and breakdowns for React + Recharts dashboard.
 */
router.get('/dashboard/stats', async (req, res) => {
    try {
        // 1. Overall counts
        const [countRows] = await pool.query(
            `SELECT 
                COUNT(*) as total_requests,
                SUM(CASE WHEN status = 'PROCESSING' THEN 1 ELSE 0 END) as processing_count,
                SUM(CASE WHEN status = 'RESOLVED' THEN 1 ELSE 0 END) as resolved_count,
                SUM(CASE WHEN status = 'FLAGGED_ANOMALY' THEN 1 ELSE 0 END) as anomaly_status_count,
                SUM(CASE WHEN status LIKE 'ESCALATED%' THEN 1 ELSE 0 END) as escalated_count
             FROM requests`
        );

        // 2. Prediction metrics
        const [predStats] = await pool.query(
            `SELECT 
                SUM(CASE WHEN predicted_priority = 'High' THEN 1 ELSE 0 END) as high_priority_count,
                SUM(CASE WHEN is_anomaly = 1 THEN 1 ELSE 0 END) as anomaly_pred_count,
                AVG(estimated_hours) as avg_estimated_hours
             FROM predictions`
        );

        // 3. Category Breakdown
        const [categoryRows] = await pool.query(
            `SELECT 
                COALESCE(predicted_category, 'General') as category,
                COUNT(*) as count
             FROM predictions
             GROUP BY predicted_category
             ORDER BY count DESC`
        );

        // 4. Priority Breakdown
        const [priorityRows] = await pool.query(
            `SELECT 
                COALESCE(predicted_priority, 'Normal') as priority,
                COUNT(*) as count
             FROM predictions
             GROUP BY predicted_priority`
        );

        // 5. Status Breakdown
        const [statusRows] = await pool.query(
            `SELECT status, COUNT(*) as count
             FROM requests
             GROUP BY status`
        );

        // 6. Recent Requests (latest 5)
        const [recentRequests] = await pool.query(
            `SELECT 
                r.id, r.ticket_code, r.description, r.amount, r.status, r.created_at,
                u.name as user_name,
                p.predicted_category, p.predicted_priority, p.estimated_hours, p.is_anomaly
             FROM requests r
             JOIN users u ON r.user_id = u.id
             LEFT JOIN predictions p ON r.id = p.request_id
             ORDER BY r.created_at DESC, r.id DESC
             LIMIT 5`
        );

        const totals = countRows[0] || {};
        const preds = predStats[0] || {};

        return res.json({
            total_requests: parseInt(totals.total_requests, 10) || 0,
            processing_count: parseInt(totals.processing_count, 10) || 0,
            resolved_count: parseInt(totals.resolved_count, 10) || 0,
            high_priority_count: parseInt(preds.high_priority_count, 10) || 0,
            average_estimated_hours: preds.avg_estimated_hours ? Math.round(parseFloat(preds.avg_estimated_hours) * 10) / 10 : 0.0,
            anomaly_count: Math.max(parseInt(totals.anomaly_status_count, 10) || 0, parseInt(preds.anomaly_pred_count, 10) || 0),
            escalated_count: parseInt(totals.escalated_count, 10) || 0,
            category_breakdown: categoryRows.map(r => ({ category: r.category, count: parseInt(r.count, 10) })),
            priority_breakdown: priorityRows.map(r => ({ priority: r.priority, count: parseInt(r.count, 10) })),
            status_breakdown: statusRows.map(r => ({ status: r.status, count: parseInt(r.count, 10) })),
            recent_activity: recentRequests.map(r => ({
                ...r,
                is_anomaly: Boolean(r.is_anomaly),
                amount: parseFloat(r.amount) || 0.0,
                estimated_hours: parseFloat(r.estimated_hours) || 0.0
            }))
        });
    } catch (err) {
        console.error('[Dashboard Stats Error]', err);
        return res.status(500).json({ error: 'Failed to load dashboard statistics.' });
    }
});

/**
 * PATCH /api/requests/:id/status
 * Allows Domain Leads (HR_LEAD, IT_LEAD, PROCUREMENT_LEAD) or ADMIN to approve,
 * resolve, reject, or override FLAGGED_ANOMALY and ESCALATED_* requests.
 * Records decision in agent_logs and updates state/budgets where appropriate.
 */
router.patch('/requests/:id/status', async (req, res) => {
    try {
        const requestId = parseInt(req.params.id, 10);
        const { status, action_taken, admin_name, role } = req.body;

        if (!status) {
            return res.status(400).json({ error: 'New status is required.' });
        }

        const allowedStatuses = [
            'PENDING', 'PROCESSING', 'RESOLVED', 'REJECTED', 
            'FLAGGED_ANOMALY', 'ESCALATED', 
            'ESCALATED_TO_HR', 'ESCALATED_TO_IT', 'ESCALATED_TO_PROCUREMENT'
        ];
        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({ error: `Invalid status. Allowed values: ${allowedStatuses.join(', ')}` });
        }

        const [existing] = await pool.query(
            `SELECT r.id, r.ticket_code, r.status, r.amount, r.user_id, u.department
             FROM requests r
             JOIN users u ON r.user_id = u.id
             WHERE r.id = ?`,
            [requestId]
        );

        if (existing.length === 0) {
            return res.status(404).json({ error: `Request ${requestId} not found.` });
        }

        const previousStatus = existing[0].status;
        const reqAmount = parseFloat(existing[0].amount) || 0.0;
        const userDept = existing[0].department || 'Engineering';

        // 1. If approving an ESCALATED_TO_PROCUREMENT request to RESOLVED, deduct the amount from OPEX budget
        if (previousStatus === 'ESCALATED_TO_PROCUREMENT' && status === 'RESOLVED' && reqAmount > 0) {
            try {
                await pool.query(
                    `UPDATE departments SET opex_budget = GREATEST(0, opex_budget - ?) WHERE name = ?`,
                    [reqAmount, userDept]
                );
            } catch (budgetErr) {
                console.error('[Update Status] Error deducting approved budget:', budgetErr.message);
            }
        }

        // 3. Determine reviewer title
        let agentName = 'Executive Admin Review';
        if (role === 'HR_LEAD') {
            agentName = `HR Lead (${admin_name || 'Priya Nair'})`;
        } else if (role === 'IT_LEAD') {
            agentName = `IT Lead (${admin_name || 'Arjun Mehta'})`;
        } else if (role === 'PROCUREMENT_LEAD') {
            agentName = `Procurement Lead (${admin_name || 'Meera Krishnan'})`;
        } else if (admin_name) {
            agentName = `Admin (${admin_name})`;
        }

        const logAction = action_taken || `Specialist review decision: Transitioned from ${previousStatus} to ${status} by ${agentName}.`;
        const resolutionSummary = action_taken || `Decision rendered: Status set to ${status} by ${agentName}.`;

        // 2. Update status and resolution_summary in requests table
        await pool.query(
            `UPDATE requests SET status = ?, resolution_summary = ? WHERE id = ?`,
            [status, resolutionSummary, requestId]
        );

        // 4. Insert audit entry in agent_logs
        await pool.query(
            `INSERT INTO agent_logs (request_id, agent_name, action_taken, updated_status, processed_at)
             VALUES (?, ?, ?, ?, NOW())`,
            [requestId, agentName, logAction, status]
        );

        return res.json({
            message: `Request status successfully updated to ${status}.`,
            request_id: requestId,
            ticket_code: existing[0].ticket_code,
            previous_status: previousStatus,
            new_status: status,
            reviewed_by: agentName
        });
    } catch (err) {
        console.error('[Update Status Error]', err);
        return res.status(500).json({ error: 'Failed to update request status.' });
    }
});

/**
 * POST /api/requests/:id/escalate
 * Allows an employee to escalate an AI Helper response or any active inquiry
 * to a human specialist lead (default ESCALATED_TO_HR).
 */
router.post('/requests/:id/escalate', async (req, res) => {
    try {
        const requestId = parseInt(req.params.id, 10);
        const { reason, target_lead } = req.body;

        const [existing] = await pool.query(
            `SELECT id, ticket_code, status FROM requests WHERE id = ?`,
            [requestId]
        );

        if (existing.length === 0) {
            return res.status(404).json({ error: `Request ${requestId} not found.` });
        }

        let targetStatus = 'ESCALATED_TO_HR';
        let targetDesk = 'HR Lead Desk (Priya Nair)';

        if (target_lead === 'IT') {
            targetStatus = 'ESCALATED_TO_IT';
            targetDesk = 'IT Lead Desk (Arjun Patel)';
        } else if (target_lead === 'PROCUREMENT') {
            targetStatus = 'ESCALATED_TO_PROCUREMENT';
            targetDesk = 'Procurement Lead Desk (Meera Sen)';
        }

        const logAction = reason 
            ? `Employee Escalation Request: ${reason}. Escalated to ${targetDesk} for human review.`
            : `Employee requested human specialist review. Escalated to ${targetDesk}.`;

        const escalationSummary = reason 
            ? `Escalated to ${targetDesk}: ${reason}` 
            : `Escalated to ${targetDesk} for specialist review.`;

        // 1. Update status and resolution_summary
        await pool.query(
            `UPDATE requests SET status = ?, resolution_summary = ? WHERE id = ?`,
            [targetStatus, escalationSummary, requestId]
        );

        // 2. Insert audit log
        await pool.query(
            `INSERT INTO agent_logs (request_id, agent_name, action_taken, updated_status, processed_at)
             VALUES (?, 'Employee Escalation Desk', ?, ?, NOW())`,
            [requestId, logAction, targetStatus]
        );

        return res.json({
            message: `Request successfully escalated to ${targetDesk}.`,
            request_id: requestId,
            ticket_code: existing[0].ticket_code,
            status: targetStatus
        });
    } catch (err) {
        console.error('[Escalate Request Error]', err);
        return res.status(500).json({ error: 'Failed to escalate request.' });
    }
});

/**
 * POST /api/requests/helper-chat
 * Multi-turn enterprise knowledge assistant conversation endpoint.
 * Grounded in verified NexaCorp enterprise facts with contextual follow-up.
 */
router.post('/requests/helper-chat', async (req, res) => {
    try {
        const { message, history, requestId } = req.body;
        if (!message || !String(message).trim()) {
            return res.status(400).json({ error: 'Message content is required.' });
        }

        const reply = await generateHelperChatResponse({
            message: String(message).trim(),
            history: Array.isArray(history) ? history : [],
            requestId: requestId ? parseInt(requestId, 10) : null
        });

        return res.json({
            reply,
            source: 'Enterprise Knowledge Assistant',
            timestamp: new Date().toISOString()
        });
    } catch (err) {
        console.error('[Helper Chat Route Error]', err);
        return res.status(500).json({ error: 'Failed to process inquiry via Knowledge Assistant.' });
    }
});

/**
 * POST /api/requests/:id/feedback
 * Records employee satisfaction feedback on a resolved request and triggers
 * automatic agent rework loop if dissatisfied.
 */
router.post('/requests/:id/feedback', async (req, res) => {
    try {
        const requestId = parseInt(req.params.id, 10);
        const { satisfied, comment } = req.body;

        if (typeof satisfied !== 'boolean') {
            return res.status(400).json({ error: 'Field "satisfied" (boolean) is required.' });
        }

        const [existing] = await pool.query(
            `SELECT r.*, p.predicted_category, p.predicted_priority, p.estimated_hours, p.is_anomaly
             FROM requests r
             LEFT JOIN predictions p ON r.id = p.request_id
             WHERE r.id = ?`,
            [requestId]
        );

        if (existing.length === 0) {
            return res.status(404).json({ error: `Request ${requestId} not found.` });
        }

        const reqRecord = existing[0];
        const cleanComment = comment ? String(comment).trim() : null;

        if (satisfied === true) {
            // Update feedback_status = 'SATISFIED'
            await pool.query(
                `UPDATE requests SET feedback_status = 'SATISFIED', feedback_comment = ? WHERE id = ?`,
                [cleanComment, requestId]
            );

            const logAction = cleanComment 
                ? `FEEDBACK_CONFIRMED: Employee confirmed resolution is satisfactory. Note: "${cleanComment}".`
                : `FEEDBACK_CONFIRMED: Employee confirmed resolution is satisfactory. Ticket verified.`;

            await pool.query(
                `INSERT INTO agent_logs (request_id, agent_name, action_taken, updated_status, processed_at)
                 VALUES (?, 'Employee Feedback Service', ?, ?, NOW())`,
                [requestId, logAction, reqRecord.status]
            );

            // Fetch updated ticket with user & prediction details
            const [updatedReq] = await pool.query(
                `SELECT r.*, u.name as user_name, u.email as user_email, u.department as user_department, u.leave_balance,
                        p.predicted_category, p.predicted_priority, p.estimated_hours, p.is_anomaly
                 FROM requests r
                 JOIN users u ON r.user_id = u.id
                 LEFT JOIN predictions p ON r.id = p.request_id
                 WHERE r.id = ?`,
                [requestId]
            );

            const [allLogs] = await pool.query(
                `SELECT id, request_id, agent_name, action_taken, updated_status, processed_at
                 FROM agent_logs
                 WHERE request_id = ?
                 ORDER BY processed_at ASC, id ASC`,
                [requestId]
            );

            return res.json({
                message: 'Satisfaction feedback confirmed successfully.',
                request: {
                    ...updatedReq[0],
                    is_anomaly: Boolean(updatedReq[0].is_anomaly),
                    amount: parseFloat(updatedReq[0].amount) || 0.0,
                    estimated_hours: parseFloat(updatedReq[0].estimated_hours) || 0.0,
                    agent_logs: allLogs
                }
            });
        } else {
            // satisfied === false -> NOT_SATISFIED, record comment, trigger reworkRequest
            await pool.query(
                `UPDATE requests SET feedback_status = 'NOT_SATISFIED', feedback_comment = ? WHERE id = ?`,
                [cleanComment, requestId]
            );

            const reworkResult = await reworkRequest({ requestId, comment: cleanComment });

            return res.json({
                message: 'Feedback received. Automatic agent rework cycle triggered.',
                request: reworkResult.request,
                new_status: reworkResult.new_status,
                rework_count: reworkResult.rework_count,
                agent_logs: reworkResult.agent_logs
            });
        }
    } catch (err) {
        console.error('[Submit Feedback Error]', err);
        return res.status(500).json({ error: `Failed to process feedback: ${err.message}` });
    }
});

/**
 * POST /api/requests/:id/advance
 * Manually advances a request workflow stage during live testing or demo.
 */
router.post('/requests/:id/advance', async (req, res) => {
    try {
        const requestId = parseInt(req.params.id, 10);
        const adminNote = req.body.action_taken || req.body.admin_note;

        const result = await advanceWorkflow(requestId, adminNote);
        return res.json({
            message: 'Workflow advanced successfully',
            result
        });
    } catch (err) {
        console.error('[Advance Workflow Error]', err);
        return res.status(500).json({ error: err.message });
    }
});

module.exports = router;
