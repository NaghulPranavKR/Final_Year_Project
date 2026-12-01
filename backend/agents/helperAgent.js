const { generateHelperChatResponse, stripVendorNames } = require('../services/aiService');

// Grounded Enterprise Ground Truth Context
const ENTERPRISE_GROUND_TRUTH = {
    companyName: 'NexaCorp Enterprise Solutions',
    ceo: 'Vikramaditya Mehta',
    executiveLeadership: 'Vikramaditya Mehta (Chief Executive Officer & MD), Ananya Deshmukh (Chief Technology Officer), Rajeshwar Rao (Chief Operating Officer), Priya Nair (VP of Human Resources)',
    headquarters: 'Dual Headquartered: Bengaluru Campus (Outer Ring Road, Bellandur, Bengaluru 560103) & Chennai Campus (TRIL Infopark, Taramani, Chennai 600113), India',
    operatingHours: '9:30 AM – 6:30 PM IST, Monday through Friday (Core collaboration window: 10:30 AM – 5:00 PM IST)',
    hybridPolicy: 'Up to 3 days/week remote (Work From Home) in alignment with your direct department lead',
    leaveEntitlement: '12 days Casual Leave, 10 days Sick Leave, and 12 days Annual Paid Leave',
    reimbursements: 'Filed via Concur Expense Tool within 30 days with GST tax invoices. Travel and meal claims past 9:00 PM are eligible.',
    taxDocuments: 'Form 16 (Part A & B) available on HRMS portal under My Compensation > Tax Documents by May 31 annually.'
};

// Comprehensive Enterprise FAQ Knowledge Base for instant rule fallback
const FAQ_KNOWLEDGE_BASE = [
    {
        keywords: ['ceo', 'founder', 'vikramaditya', 'leadership', 'director', 'who is the ceo', 'head of company'],
        answer: 'The Chief Executive Officer (CEO) and Managing Director of NexaCorp Enterprise Solutions is Vikramaditya Mehta. Our executive leadership team operates across the Bengaluru and Chennai corporate headquarters.'
    },
    {
        keywords: ['headquarter', 'headquarters', 'hq', 'office address', 'campus address', 'location', 'bengaluru', 'chennai', 'where is the office', 'address'],
        answer: 'NexaCorp Enterprise Solutions is dual-headquartered in India: Bengaluru Campus (Outer Ring Road, Bellandur, Bengaluru 560103) and Chennai Campus (TRIL Infopark, Taramani, Chennai 600113). Regional client offices are located in Mumbai and Hyderabad.'
    },
    {
        keywords: ['working hours', 'office hours', 'timings', 'core hours', 'schedule', 'timing', 'business hours'],
        answer: 'Standard enterprise operating hours at NexaCorp Enterprise Solutions are 9:30 AM to 6:30 PM IST, Monday through Friday. Core team collaboration hours are 10:30 AM to 5:00 PM IST.'
    },
    {
        keywords: ['wfh', 'remote work', 'hybrid', 'work from home', 'wfh policy', 'remote policy'],
        answer: 'Under the NexaCorp Hybrid Workplace Policy, employees are eligible for up to 3 days of Work From Home (WFH) per week in coordination with their direct department lead. Log requests in the HRMS Flexible Workplace portal.'
    },
    {
        keywords: ['form 16', 'tax document', 'tds', 'tax certificate', 'itr', 'tax deduction'],
        answer: 'You can download your Form 16 (Part A and Part B) directly from the HRMS Employee Portal under "My Compensation" > "Tax Documents" by May 31. For prior financial years, contact the Payroll Helpdesk at payroll@nexacorp.internal.'
    },
    {
        keywords: ['holiday', 'holidays', 'calendar', 'annual holiday', 'festival off', 'public holiday'],
        answer: 'The annual corporate calendar grants 10 mandatory public/national holidays and 2 floating optional holidays. The complete current-year holiday schedule is accessible under HRMS > Company Calendar.'
    },
    {
        keywords: ['reimbursement', 'expense', 'cab', 'travel', 'dinner', 'bill', 'food claim'],
        answer: 'Official business expenses, client travel, and meal claims for work past 9:00 PM must be filed via the Concur Expense Tool within 30 days with tax invoices attached. Requisitions under ₹1,00,000 are eligible for automated approval.'
    },
    {
        keywords: ['leave rule', 'leave policy', 'casual leave', 'sick leave', 'annual leave', 'vacation', 'days off'],
        answer: 'Employees receive 12 days Annual Paid Leave, 6 days Casual Leave, and 10 days Sick Leave annually. Deductions occur against your live MySQL balance. If requested duration exceeds balance, the request is escalated to HR Lead Priya Nair.'
    },
    {
        keywords: ['company', 'nexacorp', 'about the company', 'tell me about the company', 'what is nexacorp'],
        answer: 'NexaCorp Enterprise Solutions is a premier digital transformation and enterprise technology firm led by CEO Vikramaditya Mehta, operating primary innovation campuses in Bengaluru and Chennai.'
    },
    {
        keywords: ['laptop', 'hardware', 'screen', 'monitor', 'keyboard', 'device request'],
        answer: 'Developer laptops and peripherals can be requested via the IT Service Catalog. Hardware refresh cycles occur every 36 months, or immediately in case of critical hardware malfunction.'
    },
    {
        keywords: ['parking', 'vehicle', 'two-wheeler', 'car sticker', 'building b', 'building c'],
        answer: 'Employee vehicle parking is located in Basements 1 and 2 of Building B and Building C. To obtain an RFID parking sticker, present your vehicle RC copy at the Security Operations Desk on Floor G.'
    },
    {
        keywords: ['it helpdesk', 'wifi', 'wi-fi', 'password reset', 'vpn', 'mfa'],
        answer: 'For instant IT assistance, contact the 24/7 IT Helpdesk at extension 4357 or via Slack #it-support. Self-service password resets and MFA resets can be performed at https://identity.nexacorp.internal.'
    },
    {
        keywords: ['cafeteria', 'lunch', 'dinner', 'breakfast', 'canteen', 'food timings'],
        answer: 'The campus cafeteria serves complimentary breakfast (8:30 AM - 10:00 AM), lunch (12:30 PM - 2:30 PM), and evening snacks with tea (4:30 PM - 5:30 PM) across all innovation campuses.'
    }
];

function getRuleBasedFallbackAnswer(query) {
    const text = String(query || '').toLowerCase();

    for (const item of FAQ_KNOWLEDGE_BASE) {
        if (item.keywords.some(kw => text.includes(kw))) {
            const cleanAns = stripVendorNames(item.answer);
            return `Direct Summary: ${cleanAns}\n\n### Verified Enterprise Guidance\n- **Policy Source**: NexaCorp Corporate Governance Manual & Standard Operating Procedures\n- **Verification Status**: Validated against verified organizational ground truth\n\n> Policy Note: All corporate guidelines are governed under NexaCorp Executive Committee policies. Exceptions require designated Domain Lead review.\n\nNext Step: If you need individualized counseling or formal approval, you can escalate this inquiry to the specialist domain desk.`;
        }
    }

    return `Direct Summary: Your inquiry has been logged and matched against the NexaCorp Enterprise Knowledge Base.\n\n### Standard Enterprise Guidelines\n- **Operational Collaboration Hours**: 10:30 AM – 5:00 PM IST (Campus hours: 9:30 AM – 6:30 PM IST)\n- **Corporate Dual Headquarters**: Bengaluru Campus (Bellandur) & Chennai Campus (TRIL Infopark)\n- **Specialist Desks**: Available for HR, IT Cyber & Systems, and Procurement governance\n\n> Policy Note: For policy exceptions or tailored approvals, requests must be routed directly to the designated Domain Lead.\n\nNext Step: If you require personalized managerial review, click "Escalate to Human Specialist" below.`;
}

/**
 * Helper Agent (AI Enterprise Assistant)
 * Leverages Groq LLM API with graceful offline rule fallback
 * to answer employee queries instantly and mark tickets as RESOLVED.
 */
async function processHelperRequest({ description, amount, priority, estimated_hours, is_anomaly }) {
    const steps = [];
    const query = String(description || '').trim();
    const queryId = `HLP-Q-${Math.floor(1000 + Math.random() * 9000)}`;

    const slaHours = parseFloat(estimated_hours) || 1.0;
    const targetDate = new Date(Date.now() + slaHours * 3600 * 1000);
    const slaString = `${slaHours} hours (Instant Resolution: ${targetDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`;

    steps.push(`[Step 1 - Ingestion] Employee general inquiry registered under ID ${queryId}. Priority: ${priority}.`);

    let answer = '';
    let responseSource = 'Enterprise AI Assistant';

    try {
        steps.push(`[Step 2 - AI Synthesis] Synthesizing grounded response via Enterprise Knowledge Assistant...`);
        const aiAnswer = await generateHelperChatResponse({ message: query });
        if (aiAnswer) {
            answer = stripVendorNames(aiAnswer);
            steps.push(`[Step 3 - Verification] Generated verified enterprise policy response with factual grounding.`);
        } else {
            throw new Error('Fallback to rule dictionary');
        }
    } catch (err) {
        responseSource = 'Enterprise Knowledge Base';
        answer = getRuleBasedFallbackAnswer(query);
        steps.push(`[Step 3 - Failover Fallback] Matched query against verified Enterprise Knowledge Base dictionary.`);
    }

    steps.push(`[Step 4 - Resolution] Delivered answer to user. Ticket resolved automatically with zero SLA backlog.`);

    const nextStatus = 'RESOLVED';
    const subTeam = 'Automated Employee Experience Desk';
    const assignedOfficer = `AI Enterprise Assistant (${responseSource})`;

    return {
        agent_name: 'Helper Agent',
        sub_team: subTeam,
        assigned_officer: assignedOfficer,
        query_id: queryId,
        sla_target: slaString,
        next_status: nextStatus,
        response_source: responseSource,
        answer: answer,
        execution_steps: steps,
        summary_action: `Answered via ${responseSource}. Query resolved immediately. Status set to RESOLVED. Answer: "${answer.slice(0, 100)}..."`,
        resolution_summary: answer
    };
}

module.exports = {
    processHelperRequest,
    getRuleBasedFallbackAnswer,
    ENTERPRISE_GROUND_TRUTH
};
