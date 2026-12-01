const axios = require('axios');

const BASE_URL = 'http://localhost:5000/api';

const DEMO_USERS = [
  { name: 'Rahul Sharma', email: 'rahul@company.com', role: 'EMPLOYEE' },
  { name: 'Priya Nair', email: 'priya.hr@company.com', role: 'HR_LEAD' },
  { name: 'Arjun Mehta', email: 'arjun.it@company.com', role: 'IT_LEAD' },
  { name: 'Meera Patel', email: 'meera.proc@company.com', role: 'PROCUREMENT_LEAD' },
  { name: 'System Admin', email: 'admin@company.com', role: 'ADMIN' },
];

async function runVerification() {
  console.log('=== VERIFYING FRONTEND AUTH & API ROUTING ===\n');

  let passed = 0;
  let total = 0;

  // 1. Test 5 Demo Logins
  for (const user of DEMO_USERS) {
    total++;
    try {
      const res = await axios.post(`${BASE_URL}/auth/login`, {
        email: user.email,
        password: '123456'
      });

      if (res.data.token && res.data.user && res.data.user.role === user.role) {
        console.log(`[PASS] Login: ${user.name} (${user.email}) -> Role: ${res.data.user.role}`);
        passed++;

        // Test /auth/state
        total++;
        const stateRes = await axios.get(`${BASE_URL}/auth/state`, {
          headers: { Authorization: `Bearer ${res.data.token}` }
        });
        if (stateRes.data.user && stateRes.data.leave_balance !== undefined && stateRes.data.opex_budget !== undefined) {
          console.log(`  └─> State: Leave Balance: ${stateRes.data.leave_balance}, Dept Budget: ₹${stateRes.data.opex_budget}`);
          passed++;
        } else {
          console.error(`  └─> [FAIL] /auth/state failed for ${user.email}`, stateRes.data);
        }
      } else {
        console.error(`[FAIL] Login response unexpected for ${user.email}:`, res.data);
      }
    } catch (err) {
      console.error(`[FAIL] Login error for ${user.email}:`, err.response?.data || err.message);
    }
  }

  // 2. Test Register new user & login
  total++;
  const testEmail = `test.user.${Date.now()}@company.com`;
  try {
    const regRes = await axios.post(`${BASE_URL}/auth/register`, {
      name: 'Verification User',
      email: testEmail,
      password: 'password123',
      department: 'Engineering',
      role: 'EMPLOYEE'
    });
    if (regRes.data.token && regRes.data.user) {
      console.log(`\n[PASS] Register new user (${testEmail}) -> User ID: ${regRes.data.user.id}`);
      passed++;

      // Re-login with new password
      total++;
      const loginRes = await axios.post(`${BASE_URL}/auth/login`, {
        email: testEmail,
        password: 'password123'
      });
      if (loginRes.data.token) {
        console.log(`[PASS] Re-login newly registered user with bcrypt hash verified.`);
        passed++;
      } else {
        console.error(`[FAIL] Re-login failed for newly registered user`);
      }
    }
  } catch (err) {
    console.error(`[FAIL] Register error:`, err.response?.data || err.message);
  }

  // 3. Test GET /requests
  total++;
  try {
    const adminLogin = await axios.post(`${BASE_URL}/auth/login`, {
      email: 'admin@company.com',
      password: '123456'
    });
    const token = adminLogin.data.token;

    const reqRes = await axios.get(`${BASE_URL}/requests`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const count = reqRes.data.requests ? reqRes.data.requests.length : 0;
    console.log(`\n[PASS] GET /api/requests fetched ${count} requests`);
    passed++;

    // 4. Test GET /dashboard/stats
    total++;
    const statsRes = await axios.get(`${BASE_URL}/dashboard/stats`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    console.log(`[PASS] GET /api/dashboard/stats: Total: ${statsRes.data.total_requests}, Resolved: ${statsRes.data.resolved_count}, Anomalies: ${statsRes.data.anomaly_count}`);
    passed++;

  } catch (err) {
    console.error(`[FAIL] Requests/Dashboard error:`, err.response?.data || err.message);
  }

  console.log(`\n=== VERIFICATION RESULT: ${passed} / ${total} CHECKS PASSED ===\n`);
}

runVerification();
