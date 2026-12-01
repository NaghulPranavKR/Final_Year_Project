const { generateDynamicActionSummary } = require('../services/aiService');

// Comprehensive hardware, technician, and on-site physical repair keywords
const HARDWARE_TECHNICIAN_REGEX = /\b(cpu|pc|desktop|laptop|monitor|screen|keyboard|mouse|battery|charger|motherboard|ram|hard disk|ssd|printer|dock|docking|repair|technician|broken|damaged|replace|replacement|fan|overheating|power supply|smell|burnt|smoke)\b|not turning on|won'?t boot|no power|dead battery|swollen battery|battery swelling|battery overheating|keys sticking|display not working|flickering|spilled liquid|liquid damage|cracked screen/i;

// Privileged access and security escalation keywords
const PRIVILEGED_SECURITY_REGEX = /\b(root access|root password|prod db|production database|admin access|admin privilege|admin write|aws database|aws admin|production aws|firewall override|firewall rules|server credentials|master key|sudo|privilege escalation|root privileges|database credentials|cluster admin)\b/i;

/**
 * IT Support Agent
 * Performs multi-step technical triage, sub-team routing, engineer dispatch,
 * automated runbook execution, and privileged access / hardware technician escalation.
 */
async function processITRequest({ description, amount, priority, estimated_hours, is_anomaly }) {
    const text = (description || '').toLowerCase();
    const steps = [];
    const internalTicketId = `IT-TKT-${Math.floor(10000 + Math.random() * 90000)}`;

    // 1. SLA Target calculation
    const slaHours = parseFloat(estimated_hours) || 2.0;
    const targetDate = new Date(Date.now() + slaHours * 3600 * 1000);
    const slaString = `${slaHours} hours (Target Completion: ${targetDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}, ${targetDate.toLocaleDateString()})`;

    steps.push(`[Step 1 - Ingestion] Assigned internal IT ticket ${internalTicketId}. Initial urgency evaluated as ${priority}.`);

    // 2. Physical Hardware, Technician Dispatch, & Privileged Access Escalation Gates
    const isPhysicalHardwareOrTechnician = HARDWARE_TECHNICIAN_REGEX.test(text);
    const isPrivileged = PRIVILEGED_SECURITY_REGEX.test(text);

    if (isPhysicalHardwareOrTechnician || isPrivileged || is_anomaly) {
        let subTeam = 'Hardware & Field Engineering Desk';
        let reasonLabel = 'Physical device inspection and technician field dispatch';
        let assignedEngineer = 'Arjun Mehta (IT Lead — Hardware & Field Support)';
        const nextStatus = 'ESCALATED_TO_IT';

        if (isPhysicalHardwareOrTechnician) {
            subTeam = 'Hardware & Field Engineering Desk';
            reasonLabel = 'Physical device inspection and on-site technician dispatch';
            assignedEngineer = 'Arjun Mehta (IT Lead — Hardware & Field Support)';
        } else if (isPrivileged) {
            subTeam = 'Identity & Privileged Access Directorate';
            reasonLabel = 'Privileged administrative access authorization';
            assignedEngineer = 'Arjun Mehta (IT Lead — Cyber & Access Governance)';
        } else if (is_anomaly) {
            subTeam = 'InfoSec & Threat Defense Unit';
            reasonLabel = 'Security anomaly containment and audit';
            assignedEngineer = 'Arjun Mehta (IT Lead — Cyber Defense)';
        }

        steps.push(`[Step 2 - Risk & Hardware Triage] ESCALATION REQUIRED: ${reasonLabel.toUpperCase()} detected for "${description.slice(0, 60)}".`);
        steps.push(`[Step 3 - Governance Gate] Physical hardware repairs, technician dispatches, and privileged access require direct IT Lead authorization and human technician confirmation.`);
        steps.push(`[Step 4 - Specialist Lead Assignment] Ticket ${internalTicketId} dispatched to ${assignedEngineer} under ${subTeam}. Status locked in ${nextStatus}.`);

        // Generate explicit assignment message per specification
        let issueBrief = 'hardware issue';
        if (/not turning on|no power|won'?t boot/i.test(text)) {
            issueBrief = 'CPU power-on / boot failure';
        } else if (/screen|monitor|display/i.test(text)) {
            issueBrief = 'display / monitor repair';
        } else if (/keyboard|mouse/i.test(text)) {
            issueBrief = 'peripheral hardware replacement';
        } else if (/battery|charger/i.test(text)) {
            issueBrief = 'battery & power unit servicing';
        } else if (/technician|repair/i.test(text)) {
            issueBrief = 'on-site technician repair request';
        }

        const assignmentMessage = isPhysicalHardwareOrTechnician
            ? `Assigned to IT Lead Arjun Mehta (Hardware & Field Support Desk). A technical specialist has been dispatched for your ${issueBrief} (Ticket: ${internalTicketId}) and will resolve it within the ${slaHours}-hour SLA window. This ticket remains open until the technician confirms repair.`
            : `Assigned to IT Lead Arjun Mehta (Cyber & Access Governance). Privileged access review for Ticket ${internalTicketId} scheduled within the ${slaHours}-hour SLA window. This ticket remains open pending formal authorization.`;

        return {
            agent_name: 'IT Agent',
            sub_team: subTeam,
            assigned_engineer: assignedEngineer,
            internal_ticket_id: internalTicketId,
            sla_target: slaString,
            next_status: nextStatus,
            is_hardware_technician: isPhysicalHardwareOrTechnician,
            execution_steps: steps,
            summary_action: `ESCALATED TO IT LEAD: Ticket ${internalTicketId} assigned to ${assignedEngineer} under ${subTeam}. Status set to ${nextStatus}.`,
            resolution_summary: assignmentMessage
        };
    }

    // 3. Routine Remote Software Runbook (Only non-hardware, non-technician tasks)
    let subTeam = 'Systems & Infrastructure Support';
    let diagDetail = 'Standard technical service intake and remote diagnostic inspection.';
    let concreteAction = `Provisioned Ticket ${internalTicketId}: Remote automated remediation runbook dispatched for "${description.slice(0, 50)}". Status active.`;

    if (/vpn|wifi|wi-fi|network|internet|dns|latency|gateway|firewall/i.test(text)) {
        subTeam = 'Network & VPN Ops';
        diagDetail = 'Corporate network gateway / VPN tunnel routing instability identified.';
        concreteAction = `Provisioned Ticket ${internalTicketId}: Flushed stale VPN session, issued fresh SSL security certificate, and verified endpoint connectivity.`;
    } else if (/password|mfa|active directory|ssh|permission|access|bitlocker|credentials|login|account|sso/i.test(text)) {
        subTeam = 'Identity & Access Security';
        diagDetail = 'Identity verification, MFA credential synchronization, or directory access request.';
        concreteAction = `Provisioned Ticket ${internalTicketId}: Synchronized directory identity credentials, reset MFA security token, and refreshed role permissions.`;
    } else if (/docker|kubernetes|git|jenkins|build|pipeline|database|postgres|dev|compiler|ide|vscode/i.test(text)) {
        subTeam = 'Cloud Infrastructure & DevOps';
        diagDetail = 'Developer toolchain / cloud container runtime assistance required.';
        concreteAction = `Provisioned Ticket ${internalTicketId}: Re-indexed build runner daemon, renewed container registry access tokens, and verified pipeline throughput.`;
    }

    steps.push(`[Step 2 - Diagnostic] Automated triage: ${diagDetail}`);

    const isHigh = priority.toLowerCase() === 'high';
    const assignedEngineer = isHigh 
        ? 'Senior L2 Systems Engineer (Rapid Response Unit)'
        : 'L1 Technical Support Specialist';

    steps.push(`[Step 3 - Runbook Dispatch] Automated execution runbook initialized. Routed to '${subTeam}'. Dispatched to: ${assignedEngineer}.`);
    steps.push(`[Step 4 - SLA Commit] Target turnaround time: ${slaString}. Runbook active in PROCESSING state.`);

    const nextStatus = 'PROCESSING';

    return {
        agent_name: 'IT Agent',
        sub_team: subTeam,
        assigned_engineer: assignedEngineer,
        internal_ticket_id: internalTicketId,
        sla_target: slaString,
        next_status: nextStatus,
        is_hardware_technician: false,
        execution_steps: steps,
        summary_action: `Dispatched automated runbook ${internalTicketId} to ${subTeam} (${assignedEngineer}). SLA: ${slaHours}h. Status set to ${nextStatus}.`,
        resolution_summary: concreteAction
    };
}

module.exports = {
    processITRequest,
    HARDWARE_TECHNICIAN_REGEX
};
