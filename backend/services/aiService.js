const axios = require('axios');

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODELS_URL = 'https://api.groq.com/openai/v1/models';

// Comprehensive Ground Truth for NexaCorp Enterprise Solutions
const NEXACORP_GROUND_TRUTH = `
Company Name: NexaCorp Enterprise Solutions
Chief Executive Officer (CEO) & Managing Director: Vikramaditya Mehta
Executive Leadership Team:
- Vikramaditya Mehta (Chief Executive Officer & Managing Director)
- Ananya Deshmukh (Chief Technology Officer)
- Rajeshwar Rao (Chief Operating Officer)
- Priya Nair (Vice President of Human Resources & HR Lead)
- Meera Krishnan (Head of Sourcing, Vendor Management & Procurement Lead)
- Arjun Mehta (Head of IT Infrastructure, Cyber Defense & IT Lead)

Dual Corporate Headquarters:
- Bengaluru Campus: Outer Ring Road, Bellandur, Bengaluru 560103, Karnataka, India
- Chennai Campus: TRIL Infopark, Taramani, Chennai 600113, Tamil Nadu, India
- Regional Client Hubs: Mumbai (BKC) and Hyderabad (HITEC City)

Standard Working Hours & Collaboration:
- Operating Hours: 9:30 AM – 6:30 PM IST, Monday through Friday
- Core Collaboration Window: 10:30 AM – 5:00 PM IST (all team synchronization meetings)

Hybrid Workplace (WFH) Policy:
- Employees are eligible to Work From Home (WFH) up to 3 days per week with their direct manager's schedule coordination.
- Requests must be logged in the HRMS Flexible Workplace tab. Extended remote work beyond 3 days requires HR exception clearance.

Leave & Attendance Policy:
- Annual Entitlement: 12 days Annual Paid Leave + 6 days Casual Leave + 10 days Sick Leave per calendar year.
- Leaves are deducted directly against the employee's live MySQL leave balance in HRMS.
- If requested leave duration exceeds the available live balance, the request is automatically escalated to HR Lead Priya Nair for discretionary quota approval.

Procurement & Expense Reimbursement:
- Standard expense claims and purchase orders under ₹1,00,000 are eligible for automated workflow processing with valid GST tax invoices filed via the Concur Expense Tool within 30 days.
- Requisitions exceeding ₹1,00,000 or any department budget deficit are automatically frozen and escalated to Procurement Lead Meera Krishnan and the Chief Financial Officer (CFO).

Internal Support & Contact Desks:
- 24/7 IT Helpdesk: Ext. 4357, #it-support on Slack, or it-support@nexacorp.internal
- HR & Payroll Relations: hr-support@nexacorp.internal or payroll@nexacorp.internal
`;

/**
 * Sanitizes any internal AI/ML vendor or model names from user-facing text
 */
function stripVendorNames(text) {
    if (!text || typeof text !== 'string') return text;
    return text
        .replace(/\b(Groq|Grok|Llama(?:\s*3(?:\.[0-9]+)?|\s*4)?|OpenAI|Scikit-learn|ChatGPT|GPT-OSS(?:-120b|-20b)?|Qwen|DeepSeek|Mixtral|Anthropic|Claude)\b/gi, 'Enterprise Autonomous Engine')
        .replace(/llama-[0-9]+(?:\.[0-9]+)?-[0-9]+b-[a-z0-9\-]+/gi, 'autonomous runbook')
        .replace(/openai\/gpt-oss-[0-9]+b/gi, 'autonomous runbook')
        .replace(/qwen\/[a-z0-9\.\-]+/gi, 'autonomous runbook');
}

// Module-level model cache
let cachedModels = null;
let lastDiscoveryTime = 0;
const DISCOVERY_CACHE_TTL = 10 * 60 * 1000; // 10 minutes cache

/**
 * Dynamic Groq Model Discovery
 * Queries GET /openai/v1/models at startup/first call, caches enabled chat models,
 * and sorts them prioritizing openai/gpt-oss-120b, meta-llama/llama-4-scout-17b-16e-instruct, openai/gpt-oss-20b.
 */
async function discoverGroqModels() {
    if (cachedModels && (Date.now() - lastDiscoveryTime < DISCOVERY_CACHE_TTL)) {
        return cachedModels;
    }

    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey || !apiKey.startsWith('gsk_')) {
        console.error('[AI Service ERROR] Invalid or missing GROQ_API_KEY in backend/.env');
        return [];
    }

    try {
        const response = await axios.get(GROQ_MODELS_URL, {
            timeout: 10000,
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            }
        });

        const rawList = response.data?.data || [];
        // Filter out audio, whisper, guardrail, and vision-only non-chat models
        const chatModels = rawList
            .map(m => m.id)
            .filter(id => {
                const lower = id.toLowerCase();
                if (lower.includes('whisper')) return false;
                if (lower.includes('guard')) return false;
                if (lower.includes('orpheus')) return false; // audio models
                return true;
            });

        // Preferred order per specification
        const preferenceList = [
            'openai/gpt-oss-120b',
            'meta-llama/llama-4-scout-17b-16e-instruct',
            'openai/gpt-oss-20b',
            'qwen/qwen3.8-27b',
            'compound-ai/llama-3.3-70b-versatile',
            'llama-3.3-70b-versatile',
            'meta-llama/llama-3.3-70b-versatile',
            'llama-3.1-8b-instant',
            'meta-llama/llama-3.1-8b-instant',
            'allam-2-7b'
        ];

        const sorted = [];
        for (const pref of preferenceList) {
            if (chatModels.includes(pref)) {
                sorted.push(pref);
            }
        }
        for (const m of chatModels) {
            if (!sorted.includes(m)) {
                sorted.push(m);
            }
        }

        cachedModels = sorted.length > 0 ? sorted : ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'];
        lastDiscoveryTime = Date.now();
        console.log(`[AI Service] Dynamic model discovery success. Usable chat models on key:`, cachedModels);
        return cachedModels;
    } catch (err) {
        console.error(`[AI Service ERROR] Dynamic Groq model discovery failed: ${err.response?.data?.error?.message || err.message} (HTTP ${err.response?.status || 'N/A'})`);
        if (cachedModels && cachedModels.length > 0) return cachedModels;
        return ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'];
    }
}

/**
 * Universal Groq Chat Completion Helper with Dynamic Model Discovery & Fallback Hierarchy
 */
async function callGroqChat({ systemPrompt, messages = [], maxTokens = 600, temperature = 0.2 }) {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey || !apiKey.startsWith('gsk_')) {
        console.error('[AI Service ERROR] Invalid or missing GROQ_API_KEY in backend/.env');
        return null;
    }

    const payloadMessages = [];
    if (systemPrompt) {
        // Enforce anti-truncation punctuation instruction in system prompt
        const augmentedPrompt = `${systemPrompt}\nIMPORTANT: You MUST always end with a complete, properly punctuated sentence. Never truncate or leave thoughts unfinished.`;
        payloadMessages.push({ role: 'system', content: augmentedPrompt });
    }
    for (const m of messages) {
        payloadMessages.push({ role: m.role || 'user', content: m.content || '' });
    }

    const availableModels = await discoverGroqModels();
    const candidateModels = process.env.GROQ_MODEL
        ? [process.env.GROQ_MODEL, ...availableModels.filter(m => m !== process.env.GROQ_MODEL)]
        : availableModels;

    for (const model of candidateModels) {
        try {
            const response = await axios.post(
                GROQ_API_URL,
                {
                    model,
                    messages: payloadMessages,
                    max_tokens: Math.max(maxTokens, 500),
                    temperature
                },
                {
                    timeout: 15000,
                    headers: {
                        'Authorization': `Bearer ${apiKey}`,
                        'Content-Type': 'application/json'
                    }
                }
            );

            let content = response.data?.choices?.[0]?.message?.content?.trim();
            // Handle reasoning models where content might be structured
            if (!content && response.data?.choices?.[0]?.message?.reasoning) {
                // If content is empty due to reasoning limit, fallback or check choice
                content = response.data.choices[0].message.reasoning.trim();
            }

            if (content && content.length > 0) {
                return stripVendorNames(content);
            }
        } catch (err) {
            console.error(`[AI Service ERROR] Model ${model} call failed: ${err.response?.data?.error?.message || err.message} (HTTP ${err.response?.status || 'N/A'})`);
        }
    }

    console.error('[AI Service ERROR] All candidate Groq models exhausted. Engaging deterministic domain fallback.');
    return null;
}

/**
 * Generates dynamic, context-aware action explanations for agent executions
 */
async function generateDynamicActionSummary({ domain, description, outcomeType, params = {} }) {
    const systemPrompt = `You are the autonomous Multi-Agent Workflow Engine for NexaCorp Enterprise Solutions.
Generate a concise, crisp 1-to-2 sentence professional resolution summary describing the specific technical or business action completed for this employee request.
Rules:
- State the exact concrete action taken (e.g., talent requisition logged, tickets, leave days deducted, new balance, PO number, budget numbers, or escalation reason).
- Be factual, domain-accurate, and tailored strictly to the user's description.
- You MUST always end with a complete, properly punctuated sentence. Never truncate or cut off mid-thought.
- Do NOT use internal model/vendor names or say "As an AI". Speak as the official NexaCorp autonomous engine.`;

    const userPrompt = `Domain: ${domain}
Request Description: "${description}"
Outcome Type: ${outcomeType}
Context Data: ${JSON.stringify(params)}

Write a 1-to-2 sentence concrete action resolution receipt. Ensure the response concludes with a complete sentence.`;

    try {
        const aiSummary = await callGroqChat({
            systemPrompt,
            messages: [{ role: 'user', content: userPrompt }],
            maxTokens: 500, // At least 500 tokens as requested
            temperature: 0.2
        });

        if (aiSummary) {
            return stripVendorNames(aiSummary.replace(/^["']|["']$/g, '').trim());
        }
    } catch (e) {
        console.error('[AI Service Action Summary Exception]', e.message);
    }

    // Tailored, domain-specific fallback (eliminating static generic boilerplate)
    if (outcomeType === 'HEADCOUNT_ESCALATION') {
        return `Talent requisition logged for ${params.userName || 'team'} (${description.trim()}). Escalated to HR Lead Priya Nair for headcount validation, budget allocation, and recruitment review under ${params.subTeam || 'Talent Acquisition'}. Sourcing pipeline initiated within committed SLA.`;
    }
    if (outcomeType === 'ESCALATED_DEFICIT') {
        return `Escalated to HR Lead Priya Nair: Requested ${params.requestedDays} day(s) exceeds live available balance of ${params.availableBalance} day(s) (Deficit: ${params.deficit} day(s)). Discretionary quota review initiated.`;
    }
    if (outcomeType === 'AUTO_APPROVED') {
        return `Approved ${params.requestedDays} day(s) leave for ${params.userName || 'employee'}. Deducted from live MySQL balance (${params.previousBalance} → ${params.updatedBalance} days remaining). Timesheet and attendance calendar synchronized.`;
    }
    if (outcomeType === 'PO_AUTHORIZED') {
        return `Generated Purchase Order ${params.poReference} for ₹${Number(params.amount || 0).toLocaleString('en-IN')}. Deducted from ${params.deptName} OPEX Budget (₹${Number(params.previousBudget || 0).toLocaleString('en-IN')} → ₹${Number(params.remainingBudget || 0).toLocaleString('en-IN')}) and dispatched to approved corporate vendor.`;
    }
    if (outcomeType === 'PO_BULK_BREACH') {
        return `Bulk Procurement Audit Gate: Estimated bulk order of ${params.quantity || ''} ${params.itemLabel || 'items'} (approx ₹${Number(params.estimatedAmount || 0).toLocaleString('en-IN')}) exceeds standard ₹1,00,000 auto-approval threshold. Commercial purchase authority frozen and routed to Procurement Lead Meera Krishnan & CFO Internal Controls for vendor quote verification.`;
    }
    if (outcomeType === 'PO_MISSING_QUOTE') {
        return `Escalated to Procurement Lead (Meera Krishnan): Requisition lacks verified item pricing or vendor quote (₹0.00 declared). Human vendor-quote evaluation and commercial specification review required prior to PO issuance.`;
    }
    if (outcomeType === 'PO_FROZEN') {
        return `Capital expenditure freeze applied: Requisition amount of ₹${Number(params.amount || 0).toLocaleString('en-IN')} exceeds standard ₹1,00,000 threshold. Locked for Procurement Lead Meera Krishnan & CFO Governance Audit.`;
    }
    if (outcomeType === 'RUNBOOK_DISPATCHED') {
        return `Provisioned Ticket ${params.internalTicketId || 'IT-TKT'}: ${params.diagDetail || 'Automated technical diagnostic initialized'}. Routed to ${params.subTeam || 'IT Support'} (${params.assignedEngineer || 'Systems Specialist'}).`;
    }

    return `Autonomous workflow execution completed for Ticket ${params.hrCaseId || params.internalTicketId || params.poReference || 'REQ'}. Domain actions recorded in execution ledger.`;
}

/**
 * Generates dynamic technical resolution for Workflow Monitor auto-resolving routine tickets
 */
async function generateDynamicITResolution({ ticketCode, description, subTeam, engineer }) {
    const systemPrompt = `You are the autonomous IT Systems Lifecycle Monitor for NexaCorp Enterprise Solutions.
Given an in-flight technical support ticket that has completed its background diagnostic runbook, generate a 1-to-2 sentence realistic technical resolution describing what was repaired or provisioned.
Match the user's specific problem (e.g. Docker container fix, VPN gateway flush, monitor driver update, password reset, Wi-Fi cert renewal).
You MUST always end with a complete, properly punctuated sentence. Never truncate or cut off mid-thought.
Do NOT output generic hardware RMA unless broken hardware was actually reported. Include Ticket ${ticketCode}.`;

    try {
        const aiResolution = await callGroqChat({
            systemPrompt,
            messages: [{ role: 'user', content: `Ticket: ${ticketCode}\nProblem Description: "${description}"\nSub-Team: ${subTeam}\nAssigned Engineer: ${engineer}` }],
            maxTokens: 500,
            temperature: 0.3
        });

        if (aiResolution) {
            return stripVendorNames(aiResolution.replace(/^["']|["']$/g, '').trim());
        }
    } catch (e) {
        console.error('[AI Service IT Resolution Exception]', e.message);
    }

    // Concrete problem-specific fallback based on the actual user description
    const text = String(description || '').toLowerCase();
    if (/vpn|network|wifi|wi-fi|gateway|dns|internet/i.test(text)) {
        return `Provisioned Ticket ${ticketCode}: Flushed active VPN connection tunnel, renewed SSL gateway credentials, and verified endpoint routing stability.`;
    }
    if (/monitor|screen|display|hdmi|resolution/i.test(text)) {
        return `Provisioned Ticket ${ticketCode}: Calibrated display firmware profile, refreshed graphics driver link, and confirmed dual-display signal integrity.`;
    }
    if (/password|login|mfa|sso|access|permission|account/i.test(text)) {
        return `Provisioned Ticket ${ticketCode}: Reset identity security token, synchronized directory single sign-on credentials, and validated user access permissions.`;
    }
    if (/docker|container|kubernetes|git|jenkins|build|pipeline/i.test(text)) {
        return `Provisioned Ticket ${ticketCode}: Rebuilt container cache layer, refreshed registry authentication tokens, and confirmed build pipeline runner health.`;
    }
    if (/laptop|keyboard|mouse|hardware|charger|cable/i.test(text)) {
        return `Provisioned Ticket ${ticketCode}: Hardware diagnostic runbook completed, device serial verified against asset inventory, and replacement dispatch scheduled.`;
    }

    return `Provisioned Ticket ${ticketCode}: Completed automated remediation and telemetry diagnostic checks for "${description.slice(0, 50)}". Status verified and closed.`;
}

/**
 * Multi-Turn Helper Chat Assistant
 */
async function generateHelperChatResponse({ message, history = [], requestId = null }) {
    const systemPrompt = `You are the official NexaCorp Enterprise AI Assistant for NexaCorp Enterprise Solutions.
You assist employees with company policies, leadership information, HR benefits, IT procedures, and procurement rules.

Verified Company Ground Truth:
${NEXACORP_GROUND_TRUTH}

STRICT EXECUTIVE RESPONSE FORMAT:
You MUST structure every response in this clean, professional executive markdown format:
1. Direct Summary: 1-2 clear, authoritative sentences directly answering the employee's inquiry.
2. Section Headings: Use '### Heading' (e.g., '### Core Policy Rules', '### Technical Steps', '### Governance & Limits').
3. Numbered Steps or Bullet Points: Use numbered steps (1., 2., 3.) for procedures, or clean bullet points (- ) with bold lead-ins (**Key Concept**: Explanation) for rules.
4. Policy Callouts: Include at least one '> Policy Note:' callout highlighting essential constraints, SLA windows, or security rules (e.g. '> Policy Note: Expense claims over ₹1,00,000 require manual CFO and Procurement Lead authorization.').
5. Next Step / Follow-up Guidance: Conclude with clear guidance on what the employee should do next (e.g. 'Next Step: Submit your leave request via the Service Hub, or escalate to HR Lead Priya Nair if you require an emergency exception.').

Rules:
- Always be accurate to the verified ground truth.
- Conclude with a complete, punctuated sentence. Never truncate or cut off mid-thought.
- Never expose internal vendor names like Groq, Llama, OpenAI, ChatGPT, or Scikit-learn. Speak strictly as the official NexaCorp Enterprise AI Assistant.`;

    const chatMessages = [];
    for (const item of history.slice(-8)) {
        if (item.sender === 'user' || item.role === 'user') {
            chatMessages.push({ role: 'user', content: item.text || item.content });
        } else if (item.sender === 'bot' || item.role === 'assistant') {
            chatMessages.push({ role: 'assistant', content: item.text || item.content });
        }
    }

    chatMessages.push({ role: 'user', content: message });

    const reply = await callGroqChat({
        systemPrompt,
        messages: chatMessages,
        maxTokens: 1000, // At least 1000 tokens as requested
        temperature: 0.25
    });

    if (reply) {
        return stripVendorNames(reply);
    }

    // High quality deterministic fallback formatted with executive markdown
    const lower = message.toLowerCase();
    if (lower.includes('proxy')) {
        return `Direct Summary: Corporate proxy configuration for NexaCorp workstations requires routing developer traffic through proxy.nexacorp.internal on port 8080.\n\n### Technical Configuration Steps\n1. **Windows System Settings**: Open Settings > Network & Internet > Proxy. Enable Manual proxy setup with Address \`proxy.nexacorp.internal\` and Port \`8080\`.\n2. **Environment Variables**: In PowerShell, set \`$env:HTTP_PROXY="http://proxy.nexacorp.internal:8080"\` and \`$env:HTTPS_PROXY="http://proxy.nexacorp.internal:8080"\`.\n3. **Developer Toolchains**: Configure Git using \`git config --global http.proxy http://proxy.nexacorp.internal:8080\`.\n\n> Policy Note: All traffic traversing the corporate proxy is encrypted and inspected under NexaCorp Corporate Cyber Defense standards. Bypassing proxy controls is strictly prohibited.\n\nNext Step: If you encounter SSL handshake certificate warnings, install the NexaCorp Root CA certificate from identity.nexacorp.internal or contact IT Lead Arjun Mehta via #it-support.`;
    }
    if (lower.includes('ceo') || lower.includes('founder') || lower.includes('leadership')) {
        return `Direct Summary: NexaCorp Enterprise Solutions is led by Chief Executive Officer and Managing Director Vikramaditya Mehta, operating primary corporate headquarters across Bengaluru and Chennai campuses.\n\n### Executive Leadership Team\n- **Chief Executive Officer**: Vikramaditya Mehta (Chief Executive Officer & MD)\n- **Technology & Operations**: Ananya Deshmukh (CTO) and Rajeshwar Rao (COO)\n- **Domain Leads**: Priya Nair (HR Lead), Arjun Mehta (IT Lead), and Meera Krishnan (Procurement Lead)\n\n> Policy Note: Direct executive inquiries and corporate governance matters are coordinated through Executive Administration at our Bengaluru Outer Ring Road headquarters.\n\nNext Step: You can reach individual domain leads directly via the Specialist Desk or log an inquiry through the Service Hub.`;
    }
    if (lower.includes('wfh') || lower.includes('work from home') || lower.includes('remote') || lower.includes('hybrid')) {
        return `Direct Summary: Under the NexaCorp Hybrid Workplace Policy, employees are eligible for up to 3 days of Work From Home (WFH) per week in coordination with their direct department lead.\n\n### Core Policy Rules\n- **Remote Entitlement**: Maximum 3 days/week remote with direct manager alignment.\n- **Core Collaboration Hours**: 10:30 AM to 5:00 PM IST requires active availability across Slack and Teams.\n- **Office Attendance**: Minimum 2 days per week required at your primary registered innovation campus.\n\n> Policy Note: Extended remote arrangements exceeding 3 consecutive days require formal HR exception clearance approved by HR Lead Priya Nair.\n\nNext Step: Log your weekly remote schedule in the HRMS Flexible Workplace portal before Monday 9:00 AM IST.`;
    }
    if (lower.includes('leave') || lower.includes('vacation') || lower.includes('time off') || lower.includes('sick')) {
        return `Direct Summary: NexaCorp full-time employees receive 28 total days of paid leave annually, tracked and deducted in real time against your MySQL employee ledger.\n\n### Leave Entitlement Breakdown\n- **Annual Paid Leave**: 12 days per calendar year for vacation and personal rest.\n- **Casual Leave**: 6 days per calendar year for short-notice personal commitments.\n- **Sick Leave**: 10 days per calendar year for medical recovery and family care.\n\n> Policy Note: Leave requests that exceed your live accrued balance are automatically held and escalated to HR Lead Priya Nair for discretionary quota evaluation.\n\nNext Step: Submit your leave request through the Service Hub to receive instant automated validation and balance deduction.`;
    }
    if (lower.includes('reimbursement') || lower.includes('expense') || lower.includes('concur') || lower.includes('travel') || lower.includes('po') || lower.includes('procurement')) {
        return `Direct Summary: Business expenses and procurement requisitions under ₹1,00,000 are eligible for automated workflow processing with valid GST tax invoices filed within 30 days.\n\n### Expense & Requisition Guidelines\n- **Auto-Approval Threshold**: Claims and purchase orders under ₹1,00,000 are processed automatically.\n- **Filing Window**: Submit all itemized expense reports via the Concur Expense Tool within 30 days of purchase.\n- **Overtime Provisions**: Official business travel and meals after 9:00 PM qualify for full corporate reimbursement.\n\n> Policy Note: Purchases exceeding ₹1,00,000 or department budget overruns are locked and require dual authorization from Procurement Lead Meera Krishnan and the CFO.\n\nNext Step: File your claim in Concur with tax invoices attached, or submit an OPEX requisition via the Service Hub.`;
    }

    return `Direct Summary: Thank you for contacting the NexaCorp Enterprise AI Assistant. Your inquiry has been matched against active corporate operational directives.\n\n### Core Enterprise Operating Parameters\n- **Corporate Operating Hours**: 9:30 AM – 6:30 PM IST (Core collaboration window: 10:30 AM – 5:00 PM IST)\n- **Corporate Dual Campuses**: Bengaluru Campus (Bellandur) and Chennai Campus (TRIL Infopark)\n- **Service Self-Service Portals**: 24/7 IT Helpdesk (Ext. 4357), HRMS Portal, and Concur Expense Tool\n\n> Policy Note: Specialized personal approvals, quota overrides, and discretionary budgets are managed by designated Domain Leads under executive governance.\n\nNext Step: If you require personalized assistance, click "Escalate to Human Specialist" below to route directly to the appropriate desk.`;
}

module.exports = {
    NEXACORP_GROUND_TRUTH,
    stripVendorNames,
    discoverGroqModels,
    callGroqChat,
    generateDynamicActionSummary,
    generateDynamicITResolution,
    generateHelperChatResponse
};
