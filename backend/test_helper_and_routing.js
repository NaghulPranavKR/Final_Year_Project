const axios = require('axios');

async function testHelperRouting() {
  console.log('=== TESTING ACCURATE HELPER ROUTING & COMPANY KNOWLEDGE ===\n');

  // Login as demo user Rahul
  const loginRes = await axios.post('http://localhost:5000/api/auth/login', {
    email: 'rahul@company.com',
    password: '123456'
  });
  const token = loginRes.data.token;
  console.log('[PASS] Logged in as Rahul Sharma');

  const testQueries = [
    {
      description: 'Who is the CEO of this company?',
      expectedCategory: 'Helper',
      expectedKeyword: 'Vikramaditya Mehta'
    },
    {
      description: 'What is the hybrid work from home policy?',
      expectedCategory: 'Helper',
      expectedKeyword: '3 days'
    },
    {
      description: 'Where is the company headquarters located?',
      expectedCategory: 'Helper',
      expectedKeyword: 'Bengaluru'
    },
    {
      description: 'Laptop screen is completely black and won\'t turn on after restart',
      expectedCategory: 'IT Support',
      expectedKeyword: null
    }
  ];

  for (const t of testQueries) {
    console.log(`\nTesting Query: "${t.description}"`);
    try {
      const res = await axios.post('http://localhost:5000/api/requests', {
        description: t.description,
        amount: 0,
        user_id: 1
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });

      const { request, predictions, workflow, agent_logs } = res.data;
      console.log(`  Ticket Code: ${request.ticket_code}`);
      console.log(`  Returned Category: ${predictions.category}`);
      console.log(`  Assigned Agent: ${workflow.assigned_agent}`);
      console.log(`  Summary Action: ${workflow.summary_action}`);

      if (predictions.category === t.expectedCategory) {
        console.log(`  [PASS] Correctly categorized as: ${t.expectedCategory}`);
      } else {
        console.log(`  [FAIL] Expected ${t.expectedCategory}, got ${predictions.category}`);
      }

      if (t.expectedKeyword) {
        const hasKeyword = (workflow.summary_action && workflow.summary_action.includes(t.expectedKeyword)) ||
                           (agent_logs && agent_logs.some(l => l.action_taken.includes(t.expectedKeyword)));
        if (hasKeyword) {
          console.log(`  [PASS] Grounded knowledge confirmed: Found "${t.expectedKeyword}"`);
        } else {
          console.log(`  [FAIL] Expected keyword "${t.expectedKeyword}" not found in response/logs`);
        }
      }

      // Check multi-step log formatting
      if (agent_logs && agent_logs.length > 0) {
        const latestLog = agent_logs[agent_logs.length - 1];
        console.log(`  Agent Log Sample: ${latestLog.action_taken.slice(0, 160)}...`);
        const hasPipe = latestLog.action_taken.includes('|');
        const hasSteps = latestLog.action_taken.includes('[Step');
        console.log(`  [${hasPipe && hasSteps ? 'PASS' : 'WARN'}] Audit pipe & multi-step tokens: hasPipe=${hasPipe}, hasSteps=${hasSteps}`);
      }

    } catch (err) {
      console.error(`  [ERROR] Request failed:`, err.response?.data || err.message);
    }
  }

  console.log('\n=== HELPER ROUTING TEST FINISHED ===\n');
}

testHelperRouting();
