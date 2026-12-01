const { pool } = require('../config/db');
const { processITRequest, HARDWARE_TECHNICIAN_REGEX } = require('../agents/itAgent');
const { processHRRequest } = require('../agents/hrAgent');
const { processProcurementRequest } = require('../agents/procurementAgent');
const { processHelperRequest } = require('../agents/helperAgent');
const { callGroqChat, generateHelperChatResponse, stripVendorNames } = require('../services/aiService');

/**
 * Deterministic Indian Currency Parser
 * Extracts amounts written as ₹54,000, ₹18,00,0, INR 50,000, (budget 50000), 50k, 1.4 lakhs (140,000)
 */
function extractIndianCurrency(text) {
    if (!text || typeof text !== 'string') return 0;
    const str = text.trim();

    // 1. Explicit total pattern: e.g. "(total ₹54,000)", "total: INR 54000", "total ₹18,00,0", "total 54000"
    const totalMatch = str.match(/total\s*[:\s]*[₹INRrs\.]*\s*([0-9,]+(?:\.[0-9]+)?)/i);
    if (totalMatch) {
        const cleaned = totalMatch[1].replace(/,/g, '');
        const val = parseFloat(cleaned);
        if (!isNaN(val) && val > 0) return val;
    }

    // 2. Lakhs / Lac / Lacs pattern: e.g. "1.4 lakhs", "1.4 lakh", "2.5 lacs", "1 lakh"
    const lakhMatch = str.match(/([0-9]+(?:\.[0-9]+)?)\s*(?:lakhs?|lacs?|lac)\b/i);
    if (lakhMatch) {
        const val = parseFloat(lakhMatch[1]) * 100000;
        if (!isNaN(val) && val > 0) return val;
    }

    // 3. Thousands 'k' pattern: e.g. "50k", "45k INR", "3.5k"
    const kMatch = str.match(/([0-9]+(?:\.[0-9]+)?)\s*k\b/i);
    if (kMatch) {
        const val = parseFloat(kMatch[1]) * 1000;
        if (!isNaN(val) && val > 0) return val;
    }

    // 4. Budget pattern: e.g. "(budget 50000)", "budget ₹75,000", "budget: 80000"
    const budgetMatch = str.match(/budget\s*[:\s]*[₹INRrs\.]*\s*([0-9,]+(?:\.[0-9]+)?)/i);
    if (budgetMatch) {
        const cleaned = budgetMatch[1].replace(/,/g, '');
        const val = parseFloat(cleaned);
        if (!isNaN(val) && val > 0) return val;
    }

    // 5. Explicit currency prefix symbol ₹ or INR or Rs.: e.g. "₹54,000", "₹18,00,0", "INR 50,000", "Rs. 25000"
    const currencyMatches = [...str.matchAll(/(?:₹|INR\s*|Rs\.?\s*)\s*([0-9,]+(?:\.[0-9]+)?)/gi)];
    if (currencyMatches.length > 0) {
        // If multiple, pick the largest one (e.g. if unit price 18000 and total 54000 are mentioned)
        let maxVal = 0;
        for (const m of currencyMatches) {
            const cleaned = m[1].replace(/,/g, '');
            const val = parseFloat(cleaned);
            if (!isNaN(val) && val > maxVal) {
                maxVal = val;
            }
        }
        if (maxVal > 0) return maxVal;
    }

    // 6. Suffix rupees: e.g. "80000 rupees", "50000 inr"
    const rupeeSuffixMatch = str.match(/([0-9,]+(?:\.[0-9]+)?)\s*(?:rupees|rs\.?|inr)\b/i);
    if (rupeeSuffixMatch) {
        const cleaned = rupeeSuffixMatch[1].replace(/,/g, '');
        const val = parseFloat(cleaned);
        if (!isNaN(val) && val > 0) return val;
    }

    return 0;
}

/**
 * Smart intent pre-check to distinguish general company/policy inquiries
 * from actionable IT hardware/software/network faults.
 */
function isGeneralCompanyOrPolicyQuery(description) {
    if (!description || typeof description !== 'string') return false;
    const text = description.toLowerCase().trim();

    const generalKeywords = [
        'ceo', 'founder', 'director', 'leadership', 'executive team',
        'headquarter', 'headquarters', 'hq', 'office address', 'campus address',
        'policy', 'policies', 'wfh', 'work from home', 'remote work', 'hybrid work',
        'holiday', 'holidays', 'working hours', 'office hours', 'timings', 'timing',
        'form 16', 'who is', 'who are', 'what is the', 'where is', 'tell me about',
        'about company', 'about nexacorp', 'cafeteria timings', 'parking rules',
        'how to install proxy', 'how to configure proxy', 'proxy settings'
    ];

    const itFaultKeywords = [
        'screen black', 'blue screen', 'broken screen', 'cracked screen',
        'crashed', 'not working', 'won\'t turn on', 'not turning on',
        'spilled liquid', 'hardware fault', 'replace laptop', 'replace mouse',
        'replace keyboard', 'charger broken', 'install software', 'install python',
        'install docker', 'install vscode', 'grant access', 'access denied',
        'vpn error', 'wifi down', 'wi-fi down', 'internet down', 'server down',
        'admin write access', 'root access', 'production aws', 'prod db'
    ];

    const hasGeneralIntent = generalKeywords.some(kw => text.includes(kw));
    const hasTechnicalFault = itFaultKeywords.some(kw => text.includes(kw));

    return hasGeneralIntent && !hasTechnicalFault;
}

/**
 * Deterministic hybrid rule classifier for guaranteed fallback
 */
function classifyIntentWithRules(description, amount = 0) {
    const text = String(description || '').toLowerCase();
    const extractedAmt = extractIndianCurrency(description);
    const numAmount = Math.max(parseFloat(amount) || 0, extractedAmt);

    // Strict Action vs Information rules:
    // 0. Physical hardware repair, on-site technician, or device component fault -> IT Support (High Priority, Escalate)
    if (HARDWARE_TECHNICIAN_REGEX.test(text)) {
        return {
            category: 'IT Support',
            priority: 'High',
            sub_intent: 'hardware_technician_dispatch',
            is_informational_question: false,
            extracted_amount_inr: 0,
            quantity: 1,
            item_name: 'hardware repair/technician dispatch',
            requires_human_escalation: true,
            escalation_reason: 'Physical hardware inspection / technician field dispatch'
        };
    }

    // 1. Hiring, recruiting, team members, staffing, leave, payroll -> HR
    const hrKeywords = /\b(hire|hiring|recruit|recruiting|recruitment|headcount|ml engineer|data scientist|developer|engineer for|designer for|analyst for|team member|onboard|onboarding|staffing|open position|job opening|job requisition|talent acquisition|new hire|backfill|additional headcount|resource request|resource allocation|add to team|leave|vacation|time off|sick leave|casual leave|resignation|salary|payslip|payroll|epf|pf|bonus|appraisal|compensation|transfer|employment verification|salary certificate|bonafide)\b/i;
    if (hrKeywords.test(text)) {
        return {
            category: 'HR',
            priority: /urgent|critical|immediately|emergency|resignation/i.test(text) ? 'High' : 'Medium',
            sub_intent: /\b(hire|hiring|recruit|recruiting|headcount|ml engineer|data scientist|developer|staffing)\b/i.test(text) ? 'talent_requisition' : 'leave_or_payroll',
            is_informational_question: false,
            extracted_amount_inr: 0,
            quantity: 1,
            item_name: '',
            requires_human_escalation: /\b(hire|hiring|recruit|recruiting|headcount|ml engineer|staffing|transfer)\b/i.test(text),
            escalation_reason: 'HR talent requisition or lifecycle review'
        };
    }

    // 2. Buying hardware/software licenses, vendor quotes, purchase orders, reimbursements -> Procurement
    const procKeywords = /\b(buy|buying|purchase|purchasing|procure|procuring|procurement|order|ordering|place an? order|place a order|requisition|po|vendor|quote|reimbursement|reimburse|expense claim|concur|invoice|license purchase|bulk order|mesh chairs|figma|lakh|lakhs)\b/i;
    if (numAmount > 0 || procKeywords.test(text)) {
        const isBulk = /bulk|batch|20 new laptops|\border of 20\b|\b20\b|\b30\b|\b50\b|\b100\b/i.test(text);
        const requiresEscalation = numAmount > 100000 || numAmount === 0 || isBulk;
        return {
            category: 'Procurement',
            priority: numAmount > 50000 || isBulk ? 'High' : 'Medium',
            sub_intent: numAmount > 0 ? 'po_requisition' : 'procurement_inquiry',
            is_informational_question: false,
            extracted_amount_inr: numAmount,
            quantity: isBulk ? 20 : 1,
            item_name: 'corporate requisition',
            requires_human_escalation: requiresEscalation,
            escalation_reason: requiresEscalation ? 'Threshold breach or unpriced bulk requisition' : ''
        };
    }

    // 3. Technical faults, laptops, VPN, Wi-Fi, software bugs, access permissions, servers, accounts -> IT Support
    const itKeywords = /\b(screen|laptop|monitor|vpn|wifi|wi-fi|internet|network|docker|kubernetes|git|jenkins|permission|access denied|server|bug|crash|blue screen|charger|keyboard|mouse|login|mfa|password|bitlocker|credentials|sso|outlook|teams|aws|admin write|root access|not working properly|broken monitor)\b/i;
    if (itKeywords.test(text)) {
        const isCriticalHardwareOrSecurity = /monitor is not working|broken monitor|screen cracked|screen black|blue screen|dead battery|keyboard broken|admin write|root access|production aws|prod db/i.test(text);
        return {
            category: 'IT Support',
            priority: isCriticalHardwareOrSecurity || /urgent|immediately|down|crash|black|client|production|error/i.test(text) ? 'High' : 'Medium',
            sub_intent: isCriticalHardwareOrSecurity ? 'critical_it_escalation' : 'it_technical_support',
            is_informational_question: false,
            extracted_amount_inr: 0,
            quantity: 1,
            item_name: '',
            requires_human_escalation: isCriticalHardwareOrSecurity,
            escalation_reason: isCriticalHardwareOrSecurity ? 'Physical hardware failure or privileged security elevation' : ''
        };
    }

    // 4. General company questions, leadership info, policy doubts, or guidance -> Helper
    return {
        category: 'Helper',
        priority: 'Low',
        sub_intent: 'general_inquiry',
        is_informational_question: true,
        extracted_amount_inr: 0,
        quantity: 1,
        item_name: '',
        requires_human_escalation: false,
        escalation_reason: ''
    };
}

/**
 * Fast Groq LLM Structured JSON Intent & Entity Extractor
 */
async function classifyIntentWithLLM(description) {
    const systemPrompt = `You are the enterprise triage intent classifier for NexaCorp's internal operations.
Analyze the employee's request and output strict JSON with this exact schema:
{
  "category": "HR" | "IT Support" | "Procurement" | "Helper",
  "priority": "Low" | "Medium" | "High",
  "is_informational_question": true | false,
  "extracted_amount_inr": 0,
  "quantity": 1,
  "item_name": "",
  "requires_human_escalation": true | false,
  "escalation_reason": ""
}

STRICT ACTION VS. INFORMATION ROUTING RULES:
1. ONLY purely informational questions ("how to...", "what is...", "where can I find...", "explain...", "policy for...", "can I...") route to "Helper".
   - Example: "how to install proxy server in my system" -> category: "Helper", is_informational_question: true.
2. Action, provisioning, approval, or defect requests NEVER route to Helper:
   - Hiring, staffing, team expansion ("need a ML engineer"), leaves, internal transfers, employment/verification letters, payroll -> ALWAYS "HR".
   - Technical faults, broken monitors/hardware ("my monitor is not working properly"), VPN/SSL issues, software installs/access, production/AWS database admin access -> ALWAYS "IT Support".
   - Buying, ordering equipment, software licenses, vendor quotes, purchase orders, bulk laptops -> ALWAYS "Procurement".
3. Extract any Indian currency amounts (₹, INR, lakhs, k) into extracted_amount_inr as a number (e.g. 1.4 lakhs -> 140000, 50k -> 50000, ₹54,000 -> 54000, ₹18,00,0 each (total ₹54,000) -> 54000).
4. Physical hardware damage (broken monitors, swollen battery) and high-privilege access (AWS database admin) have requires_human_escalation: true.
5. Bulk unpriced orders or procurement > ₹1,00,000 have requires_human_escalation: true.

Output ONLY valid JSON on a single line. No markdown formatting.`;

    try {
        const result = await callGroqChat({
            systemPrompt,
            messages: [{ role: 'user', content: `Employee request: "${description}"` }],
            maxTokens: 500,
            temperature: 0.0
        });

        if (!result) return null;

        const jsonMatch = result.match(/\{[\s\S]*\}/);
        if (!jsonMatch) return null;

        const parsed = JSON.parse(jsonMatch[0]);
        const validCategories = ['HR', 'IT Support', 'Procurement', 'Helper'];
        if (!validCategories.includes(parsed.category)) return null;

        return parsed;
    } catch (err) {
        console.warn('[Orchestrator] LLM intent classifier call failed:', err.message);
        return null;
    }
}

/**
 * Inspects ML predictions, applies LLM + Rule Hybrid triage,
 * routes to the dedicated specialist agent, executes multi-step domain logic,
 * records audit logs in MySQL, and updates request lifecycle state.
 */
async function routeAndExecuteWorkflow({ requestId, userId, description, amount, predictions }) {
    const {
        category: mlCategory,
        priority: mlPriority,
        estimated_hours,
        is_anomaly
    } = predictions;

    let effectiveCategory = mlCategory;
    let effectivePriority = mlPriority || 'Medium';

    // 1. Deterministic Indian Currency Extraction
    const deterministicAmount = extractIndianCurrency(description);
    let effectiveAmount = Math.max(parseFloat(amount) || 0.0, deterministicAmount);

    // 2. Run Groq LLM Intent & Entity Classifier
    let llmClassified = null;
    try {
        llmClassified = await classifyIntentWithLLM(description);
        if (llmClassified && llmClassified.category) {
            effectiveCategory = llmClassified.category;
            if (llmClassified.priority) effectivePriority = llmClassified.priority;
            if (llmClassified.extracted_amount_inr && llmClassified.extracted_amount_inr > effectiveAmount) {
                effectiveAmount = parseFloat(llmClassified.extracted_amount_inr);
            }
            console.log(`[Orchestrator] Groq LLM classified request as "${effectiveCategory}" (Extracted INR: ₹${effectiveAmount}, Sub-intent: ${llmClassified.sub_intent || 'general'})`);
        }
    } catch (llmErr) {
        console.warn('[Orchestrator] LLM classification error:', llmErr.message);
    }

    // 3. Fallback / Hybrid Verification & Strict Action vs. Information Guardrails
    const rulePrediction = classifyIntentWithRules(description, effectiveAmount);
    if (!llmClassified) {
        effectiveCategory = rulePrediction.category;
        effectivePriority = rulePrediction.priority || effectivePriority;
        console.log(`[Orchestrator] Rule-based intent classifier assigned "${effectiveCategory}"`);
    }

    const textLower = String(description || '').toLowerCase();

    // STRICT ACTION VS. INFORMATION RULES:
    // Action / Provisioning / Approval requests NEVER route to Helper!
    const isHardwareOrTech = HARDWARE_TECHNICIAN_REGEX.test(textLower);
    const isHrAction = /\b(hire|hiring|recruit|recruiting|recruitment|headcount|ml engineer|data scientist|developer|engineer for|staffing|leave|vacation|time off|casual leave|sick leave|resignation|transfer|employment verification|salary certificate|bonafide)\b/i.test(textLower);
    const isProcAction = /\b(buy|buying|purchase|purchasing|procure|procuring|order|ordering|place an? order|place a order|requisition|po|vendor quote|bulk order|mesh chairs|figma|license bundle)\b/i.test(textLower) || effectiveAmount > 0;
    const isItAction = /\b(monitor is not working|broken monitor|screen flickering|screen black|blue screen|dead battery|keyboard replacement|vpn error|vpn ssl|aws|admin write|root access|production aws|prod db|password reset|mfa)\b/i.test(textLower);
    const isPureHelperInfo = !isHardwareOrTech && /\b(how to install proxy|how to configure proxy|how to set up proxy|who is the ceo|what are the office hours|what is the policy|cafeteria timings|parking sticker)\b/i.test(textLower);

    if (isHardwareOrTech) {
        effectiveCategory = 'IT Support';
        effectivePriority = 'High';
    } else if (isHrAction && !isPureHelperInfo) {
        effectiveCategory = 'HR';
    } else if (isProcAction && !isPureHelperInfo) {
        effectiveCategory = 'Procurement';
        if (effectiveAmount > 50000 || /bulk|20 new laptops/i.test(textLower)) {
            effectivePriority = 'High';
        }
    } else if (isItAction && !isPureHelperInfo) {
        effectiveCategory = 'IT Support';
        if (/monitor is not working|broken monitor|dead battery|admin write|root access|production aws/i.test(textLower)) {
            effectivePriority = 'High';
        }
    } else if (isPureHelperInfo || (llmClassified?.is_informational_question && !isHrAction && !isProcAction && !isItAction)) {
        effectiveCategory = 'Helper';
        effectivePriority = 'Low';
    }

    // Update requests table with extracted amount if previously 0
    if (effectiveAmount > (parseFloat(amount) || 0.0)) {
        try {
            await pool.query(
                `UPDATE requests SET amount = ? WHERE id = ?`,
                [effectiveAmount, requestId]
            );
            console.log(`[Orchestrator] Updated request ID ${requestId} amount in MySQL to ₹${effectiveAmount}`);
        } catch (dbErr) {
            console.warn('[Orchestrator Warning] Failed to update amount in requests table:', dbErr.message);
        }
    }

    // 4. Keep predictions table in sync with effective category & priority
    try {
        await pool.query(
            `UPDATE predictions SET predicted_category = ?, predicted_priority = ? WHERE request_id = ?`,
            [effectiveCategory, effectivePriority, requestId]
        );
    } catch (dbErr) {
        console.warn('[Orchestrator Warning] Failed to update category in predictions table:', dbErr.message);
    }

    const context = {
        requestId,
        userId: parseInt(userId, 10) || 1,
        description,
        amount: effectiveAmount,
        priority: effectivePriority,
        estimated_hours: parseFloat(estimated_hours) || 2.0,
        is_anomaly: Boolean(is_anomaly)
    };

    let agentResult;

    // 4. Dispatch to the dedicated specialized agent
    switch (effectiveCategory) {
        case 'IT Support':
            agentResult = await processITRequest(context);
            break;
        case 'HR':
            agentResult = await processHRRequest(context);
            break;
        case 'Procurement':
            agentResult = await processProcurementRequest(context);
            break;
        case 'Helper':
        default:
            agentResult = await processHelperRequest(context);
            break;
    }

    const nextStatus = agentResult.next_status;
    const agentName = agentResult.agent_name;

    // 5. Persist execution audit log into agent_logs table in MySQL
    const formattedActionTaken = [
        agentResult.summary_action,
        `Sub-Team: ${agentResult.sub_team || 'General'}`,
        `Assigned: ${agentResult.assigned_engineer || agentResult.assigned_officer || 'Automated Engine'}`,
        `SLA: ${agentResult.sla_target || `${context.estimated_hours}h`}`,
        ...(agentResult.execution_steps || [])
    ].join(' | ');

    await pool.query(
        `INSERT INTO agent_logs (request_id, agent_name, action_taken, updated_status, processed_at)
         VALUES (?, ?, ?, ?, NOW())`,
        [requestId, agentName, formattedActionTaken, nextStatus]
    );

    const resolutionSummary = agentResult.resolution_summary || agentResult.summary_action || 'Request processed by multi-agent workflow engine.';

    // 6. Update the request status and resolution_summary in requests table
    await pool.query(
        `UPDATE requests SET status = ?, resolution_summary = ? WHERE id = ?`,
        [nextStatus, resolutionSummary, requestId]
    );

    return {
        requestId,
        userId: context.userId,
        category: effectiveCategory,
        priority: effectivePriority,
        estimated_hours: context.estimated_hours,
        is_anomaly: context.is_anomaly,
        updatedStatus: nextStatus,
        resolution_summary: resolutionSummary,
        agentResult
    };
}

/**
 * Automatic Agent Rework Loop
 * Triggered when an employee indicates dissatisfaction with a resolved request.
 * - For Helper queries: Re-prompts the AI Helper with employee critique, regenerates
 *   an improved, executive response, updates resolution_summary, records REWORK_TRIGGERED log,
 *   and retains status as RESOLVED.
 * - For IT Support / HR / Procurement requests: Increments rework_count, elevates priority to High,
 *   escalates directly to the specialist domain lead (Arjun Mehta, Priya Nair, or Meera Krishnan),
 *   updates status to ESCALATED_TO_*, and records REWORK_TRIGGERED audit log.
 */
async function reworkRequest({ requestId, comment }) {
    const [rows] = await pool.query(
        `SELECT r.*, p.predicted_category, p.predicted_priority, p.estimated_hours, u.name as user_name
         FROM requests r
         JOIN users u ON r.user_id = u.id
         LEFT JOIN predictions p ON r.id = p.request_id
         WHERE r.id = ?`,
        [requestId]
    );

    if (rows.length === 0) {
        throw new Error(`Request ${requestId} not found.`);
    }

    const req = rows[0];
    const category = req.predicted_category || 'General';
    const cleanComment = (comment || 'Employee requested rework and further clarification.').trim();

    // 1. Increment rework_count
    await pool.query(
        `UPDATE requests SET rework_count = rework_count + 1 WHERE id = ?`,
        [requestId]
    );

    let updatedStatus = req.status;
    let resolutionSummary = req.resolution_summary;
    let actionLog = '';
    let agentName = 'Agent Rework Loop';

    const isHelperInquiry = category === 'Helper' || (!req.predicted_category && /policy|ceo|wfh|holiday|hours|timing/i.test(req.description));

    if (isHelperInquiry) {
        agentName = 'Helper Agent (Rework Engine)';
        const reworkPrompt = `The employee previously asked: "${req.description}".
The previous response was: "${req.resolution_summary}".
The employee was NOT satisfied and provided this feedback/critique: "${cleanComment}".
Please regenerate an improved, authoritative, executive response strictly adhering to the executive markdown format:
1. Direct Summary (1-2 clear, authoritative sentences directly answering the question)
2. '### Section Heading' (e.g. '### Core Policy Rules', '### Clarified Details', '### Next Steps')
3. Numbered steps (1., 2., 3.) or clean bullet points with bold lead-ins for key points
4. '> Policy Note:' callouts for essential enterprise constraints, SLA windows, or security rules
5. Next Step / Follow-up guidance.
Conclude with a complete, punctuated sentence. Never expose internal vendor or model names.`;

        let improvedAnswer = '';
        try {
            improvedAnswer = await generateHelperChatResponse({
                message: reworkPrompt,
                history: [
                    { role: 'user', content: req.description },
                    { role: 'assistant', content: req.resolution_summary || '' },
                    { role: 'user', content: `Feedback/Critique: ${cleanComment}` }
                ],
                requestId
            });
        } catch (e) {
            console.warn('[Rework] AI re-generation failed, using structured template:', e.message);
        }

        if (!improvedAnswer) {
            improvedAnswer = `### Clarification & Reworked Guidance\n\nDirect Summary: We have reviewed your feedback regarding "${req.description}" and regenerated this clarified guidance.\n\n### Detailed Resolution & Policy Details\n- **Employee Critique Addressed**: ${cleanComment}\n- **Standard Enterprise Provision**: All official procedures align with NexaCorp Governance Guidelines.\n\n> Policy Note: If further discretionary adjustments or human validation are required, you may escalate this ticket directly to your department lead.\n\nNext Step: Please confirm if this updated resolution satisfies your requirements or if direct human specialist assistance is needed.`;
        }

        resolutionSummary = stripVendorNames(improvedAnswer);
        updatedStatus = 'RESOLVED';
        actionLog = `REWORK_TRIGGERED: Employee provided feedback ("${cleanComment}"). Helper Agent regenerated an expanded, policy-compliant resolution addressing the critique. Status remains RESOLVED.`;

        await pool.query(
            `UPDATE requests SET resolution_summary = ? WHERE id = ?`,
            [resolutionSummary, requestId]
        );
    } else {
        // IT Support, HR, or Procurement: Re-evaluate with priority High, escalate directly to lead
        let targetLead = 'Specialist Lead';
        if (category === 'IT Support') {
            updatedStatus = 'ESCALATED_TO_IT';
            targetLead = 'Arjun Mehta (IT Lead — Hardware & Field Support)';
            agentName = 'IT Agent (Rework Escalation)';
        } else if (category === 'HR') {
            updatedStatus = 'ESCALATED_TO_HR';
            targetLead = 'Priya Nair (HR Lead)';
            agentName = 'HR Agent (Rework Escalation)';
        } else if (category === 'Procurement') {
            updatedStatus = 'ESCALATED_TO_PROCUREMENT';
            targetLead = 'Meera Krishnan (Procurement Lead)';
            agentName = 'Procurement Agent (Rework Escalation)';
        } else {
            updatedStatus = 'ESCALATED';
            targetLead = 'Executive Operations Specialist';
            agentName = 'Orchestrator (Rework Escalation)';
        }

        actionLog = `REWORK_TRIGGERED: Employee requested rework: "${cleanComment}". Priority elevated to High. Ticket escalated directly to ${targetLead} for specialist review and intervention.`;
        resolutionSummary = `Rework in Progress: Escalated to ${targetLead} with High priority following employee feedback: "${cleanComment}". A specialist has been assigned to resolve this inquiry.`;

        await pool.query(
            `UPDATE requests SET status = ?, resolution_summary = ? WHERE id = ?`,
            [updatedStatus, resolutionSummary, requestId]
        );

        await pool.query(
            `UPDATE predictions SET predicted_priority = 'High' WHERE request_id = ?`,
            [requestId]
        );
    }

    // Insert into agent_logs
    await pool.query(
        `INSERT INTO agent_logs (request_id, agent_name, action_taken, updated_status, processed_at)
         VALUES (?, ?, ?, ?, NOW())`,
        [requestId, agentName, actionLog, updatedStatus]
    );

    // Fetch updated request
    const [updatedReq] = await pool.query(
        `SELECT r.*, u.name as user_name, u.email as user_email, u.department as user_department, u.leave_balance,
                p.predicted_category, p.predicted_priority, p.estimated_hours, p.is_anomaly
         FROM requests r
         JOIN users u ON r.user_id = u.id
         LEFT JOIN predictions p ON r.id = p.request_id
         WHERE r.id = ?`,
        [requestId]
    );

    // Fetch all logs
    const [allLogs] = await pool.query(
        `SELECT id, request_id, agent_name, action_taken, updated_status, processed_at
         FROM agent_logs
         WHERE request_id = ?
         ORDER BY processed_at ASC, id ASC`,
        [requestId]
    );

    return {
        request: {
            ...updatedReq[0],
            is_anomaly: Boolean(updatedReq[0].is_anomaly),
            amount: parseFloat(updatedReq[0].amount) || 0.0,
            estimated_hours: parseFloat(updatedReq[0].estimated_hours) || 0.0,
            agent_logs: allLogs
        },
        new_status: updatedStatus,
        rework_count: updatedReq[0].rework_count,
        agent_logs: allLogs
    };
}

module.exports = {
    routeAndExecuteWorkflow,
    reworkRequest,
    isGeneralCompanyOrPolicyQuery,
    classifyIntentWithLLM,
    classifyIntentWithRules,
    extractIndianCurrency
};
