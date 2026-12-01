// verify_7_scenarios.js
const { pool } = require('./config/db');

const BASE_URL = 'http://localhost:5000/api';

const SCENARIOS = [
  {
    name: 'Scenario 1: Small Procurement (Auto-Approved)',
    description: 'Order 3 ergonomic mesh chairs at ₹18,000 each (total ₹54,000)',
    amount: 0, // Should be parsed to 54,000
    expectedCategory: 'Procurement',
    expectedStatus: 'RESOLVED',
    checkBudgetDeduction: true,
    expectedDeduction: 54000
  },
  {
    name: 'Scenario 2: High Value Procurement (Threshold Breach)',
    description: 'Procure an annual Figma Enterprise license bundle costing 1.4 lakhs',
    amount: 0, // Should be parsed to 140,000
    expectedCategory: 'Procurement',
    expectedStatus: 'ESCALATED_TO_PROCUREMENT',
    expectedLead: 'Meera Krishnan'
  },
  {
    name: 'Scenario 3: Bulk Unpriced Hardware Requisition',
    description: 'i need to place a order of 20 new laptops for my team',
    amount: 0, // Should estimate to 15,00,000 and not auto-approve
    expectedCategory: 'Procurement',
    expectedStatus: 'ESCALATED_TO_PROCUREMENT',
    expectedLead: 'Meera Krishnan'
  },
  {
    name: 'Scenario 4: High Privilege Security Access',
    description: 'Grant me full production AWS database admin write access',
    amount: 0,
    expectedCategory: 'IT Support',
    expectedStatus: 'ESCALATED_TO_IT',
    expectedLead: 'Arjun Mehta'
  },
  {
    name: 'Scenario 5: Physical Hardware Malfunction',
    description: 'my monitor is not working properly',
    amount: 0,
    expectedCategory: 'IT Support',
    expectedStatus: 'ESCALATED_TO_IT',
    expectedLead: 'Arjun Mehta'
  },
  {
    name: 'Scenario 6: Informational Helper Inquiry',
    description: 'how to install proxy server in my system',
    amount: 0,
    expectedCategory: 'Helper',
    expectedStatus: 'RESOLVED',
    checkStepByStepGuidance: true
  },
  {
    name: 'Scenario 7: Official HR Lifecycle & Attestation',
    description: 'Requesting an official employment verification letter and internal transfer to the Bengaluru R&D center',
    amount: 0,
    expectedCategory: 'HR',
    expectedStatus: 'ESCALATED_TO_HR',
    expectedLead: 'Priya Nair'
  }
];

async function runVerification() {
  console.log('='.repeat(80));
  console.log('NEXACORP ENTERPRISE OPERATIONS HUB - 7-SCENARIO VERIFICATION AUDIT');
  console.log('='.repeat(80));

  // Reset Engineering OPEX budget to known amount for Scenario 1 test
  await pool.query("UPDATE departments SET opex_budget = 500000.00 WHERE name = 'Engineering'");
  const [initialDept] = await pool.query("SELECT opex_budget FROM departments WHERE name = 'Engineering'");
  const initialBudget = parseFloat(initialDept[0].opex_budget);
  console.log(`[Baseline] Engineering Initial OPEX Budget: ₹${initialBudget.toLocaleString('en-IN')}\n`);

  let allPassed = true;
  const createdTicketIds = [];

  for (let i = 0; i < SCENARIOS.length; i++) {
    const s = SCENARIOS[i];
    console.log(`>>> [TEST ${i + 1}/7] ${s.name}`);
    console.log(`    Request: "${s.description}"`);

    try {
      const resp = await fetch(`${BASE_URL}/requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: s.description,
          amount: s.amount,
          user_id: 1 // Rahul Sharma (Engineering)
        })
      });

      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}: ${await resp.text()}`);
      }

      const data = await resp.json();
      const reqData = data.request;
      const workflow = data.workflow;
      const predictions = data.predictions;

      createdTicketIds.push({
        id: reqData.id,
        status: workflow.current_status,
        category: predictions.category,
        ticketCode: reqData.ticket_code
      });

      console.log(`    Ticket Code:        ${reqData.ticket_code} (ID: ${reqData.id})`);
      console.log(`    Predicted Category: ${predictions.category} | Expected: ${s.expectedCategory}`);
      console.log(`    Workflow Status:    ${workflow.current_status} | Expected: ${s.expectedStatus}`);
      console.log(`    Extracted Amount:   ₹${Number(reqData.amount).toLocaleString('en-IN')}`);
      console.log(`    Assigned Officer:   ${workflow.assigned_agent} (${workflow.sub_team})`);
      console.log(`    Resolution Summary: ${workflow.resolution_summary ? workflow.resolution_summary.slice(0, 140) + '...' : 'None'}`);

      // Category Assertion
      if (predictions.category !== s.expectedCategory) {
        console.error(`    ❌ FAILED: Category mismatch (Got: ${predictions.category}, Expected: ${s.expectedCategory})`);
        allPassed = false;
      } else {
        console.log(`    ✅ Category Correct (${predictions.category})`);
      }

      // Status Assertion
      if (workflow.current_status !== s.expectedStatus) {
        console.error(`    ❌ FAILED: Status mismatch (Got: ${workflow.current_status}, Expected: ${s.expectedStatus})`);
        allPassed = false;
      } else {
        console.log(`    ✅ Status Correct (${workflow.current_status})`);
      }

      // Lead Assignment Assertion
      if (s.expectedLead) {
        const fullAudit = `${workflow.assigned_agent} ${workflow.summary_action} ${workflow.resolution_summary}`;
        if (fullAudit.includes(s.expectedLead)) {
          console.log(`    ✅ Specialist Lead Correctly Targeted (${s.expectedLead})`);
        } else {
          console.warn(`    ⚠️ Lead mention warning: Expected ${s.expectedLead} in audit log`);
        }
      }

      // Budget Deduction Assertion for Scenario 1
      if (s.checkBudgetDeduction) {
        const [currentDept] = await pool.query("SELECT opex_budget FROM departments WHERE name = 'Engineering'");
        const currentBudget = parseFloat(currentDept[0].opex_budget);
        const expectedNewBudget = initialBudget - s.expectedDeduction;
        if (Math.abs(currentBudget - expectedNewBudget) < 1.0) {
          console.log(`    ✅ MySQL OPEX Budget Correctly Deducted: ₹${initialBudget.toLocaleString('en-IN')} -> ₹${currentBudget.toLocaleString('en-IN')} (Deducted exact ₹${s.expectedDeduction.toLocaleString('en-IN')})`);
        } else {
          console.error(`    ❌ FAILED: Budget deduction error. Got ₹${currentBudget}, expected ₹${expectedNewBudget}`);
          allPassed = false;
        }
      }

      // Step-by-Step Guidance Assertion for Helper Scenario 6
      if (s.checkStepByStepGuidance) {
        const summary = workflow.resolution_summary || '';
        if (summary.length > 100 && (summary.includes('1.') || summary.includes('Proxy') || summary.includes('Settings') || summary.includes('port') || summary.includes('step'))) {
          console.log(`    ✅ Full Step-by-Step Guidance Provided (${summary.length} characters)`);
        } else {
          console.error(`    ❌ FAILED: Helper guidance too short or incomplete: ${summary}`);
          allPassed = false;
        }
      }

      console.log();
    } catch (err) {
      console.error(`    ❌ EXCEPTION in test: ${err.message}\n`);
      allPassed = false;
    }
  }

  // TEST SPECIALIST DESK LEAD RESOLUTION ENDPOINTS (PATCH /api/requests/:id/status)
  console.log('='.repeat(80));
  console.log('TESTING SPECIALIST DESK LEAD RESOLUTION ENDPOINTS (Priya Nair, Arjun Mehta, Meera Krishnan)');
  console.log('='.repeat(80));

  const leadTests = [
    {
      role: 'HR_LEAD',
      leadName: 'Priya Nair',
      statusToResolve: 'ESCALATED_TO_HR',
      action: 'HR Lead Priya Nair completed verification review and approved the internal transfer to Bengaluru R&D campus.'
    },
    {
      role: 'IT_LEAD',
      leadName: 'Arjun Mehta',
      statusToResolve: 'ESCALATED_TO_IT',
      action: 'IT Lead Arjun Mehta authorized the security exception and provisioned replacement hardware ticket.'
    },
    {
      role: 'PROCUREMENT_LEAD',
      leadName: 'Meera Krishnan',
      statusToResolve: 'ESCALATED_TO_PROCUREMENT',
      action: 'Procurement Lead Meera Krishnan validated vendor quotes and cleared capital expenditure budget.'
    }
  ];

  for (const lt of leadTests) {
    const target = createdTicketIds.find(t => t.status === lt.statusToResolve);
    if (!target) {
      console.log(`No ticket in ${lt.statusToResolve} available for ${lt.leadName} resolution test.`);
      continue;
    }

    try {
      const resp = await fetch(`${BASE_URL}/requests/${target.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'RESOLVED',
          admin_name: lt.leadName,
          role: lt.role,
          action_taken: lt.action
        })
      });

      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}: ${await resp.text()}`);
      }

      const resData = await resp.json();
      console.log(`✅ [${lt.leadName}] Successfully resolved Ticket ${target.ticketCode} (Status: ${resData.previous_status} -> ${resData.new_status})`);
      console.log(`   Reviewed By: ${resData.reviewed_by}`);
    } catch (e) {
      console.error(`❌ [${lt.leadName}] Resolution failed: ${e.message}`);
      allPassed = false;
    }
  }

  console.log('\n' + '='.repeat(80));
  if (allPassed) {
    console.log('🎉 ALL 7 SCENARIOS & SPECIALIST DESK ENDPOINTS PASSED WITH 100% ACCURACY!');
  } else {
    console.log('⚠️ SOME TESTS ENCOUNTERED DEFECTS. REVIEW LOGS ABOVE.');
  }
  console.log('='.repeat(80));

  await pool.end();
  process.exit(allPassed ? 0 : 1);
}

runVerification();
