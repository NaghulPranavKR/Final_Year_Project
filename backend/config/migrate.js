const bcrypt = require('bcryptjs');
const { pool } = require('./db');

/**
 * Safe, idempotent database schema migration and state seeding.
 * Ensures all new tables, columns, ENUM values, and specialist users exist
 * without destroying or breaking existing records.
 */
async function runMigrations() {
    console.log('[Migration] Checking database schema and role definitions...');

    // 1. Create departments table if not exists
    await pool.query(`
        CREATE TABLE IF NOT EXISTS departments (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(100) NOT NULL UNIQUE,
            opex_budget DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 2. Seed departments if missing
    const defaultDepartments = [
        { name: 'Engineering', budget: 500000.00 },
        { name: 'HR', budget: 250000.00 },
        { name: 'Operations', budget: 400000.00 },
        { name: 'Finance', budget: 600000.00 },
        { name: 'General', budget: 300000.00 }
    ];

    for (const dept of defaultDepartments) {
        await pool.query(`
            INSERT INTO departments (name, opex_budget)
            VALUES (?, ?)
            ON DUPLICATE KEY UPDATE name = name;
        `, [dept.name, dept.budget]);
    }

    // 3. Ensure users table has leave_balance column
    const [userColumns] = await pool.query(`SHOW COLUMNS FROM users LIKE 'leave_balance'`);
    if (userColumns.length === 0) {
        console.log('[Migration] Adding leave_balance column to users table...');
        await pool.query(`ALTER TABLE users ADD COLUMN leave_balance INT NOT NULL DEFAULT 12`);
    }

    // 4. Update users.role ENUM to include specialist leads
    console.log('[Migration] Updating users.role ENUM definitions...');
    await pool.query(`
        ALTER TABLE users MODIFY COLUMN role 
        ENUM('EMPLOYEE', 'HR_LEAD', 'IT_LEAD', 'PROCUREMENT_LEAD', 'ADMIN') 
        NOT NULL DEFAULT 'EMPLOYEE'
    `);

    // 5. Update requests.status ENUM to include escalation states
    console.log('[Migration] Updating requests.status ENUM definitions...');
    await pool.query(`
        ALTER TABLE requests MODIFY COLUMN status 
        ENUM('PENDING', 'PROCESSING', 'RESOLVED', 'REJECTED', 'FLAGGED_ANOMALY', 'ESCALATED', 'ESCALATED_TO_HR', 'ESCALATED_TO_IT', 'ESCALATED_TO_PROCUREMENT') 
        NOT NULL DEFAULT 'PENDING'
    `);

    // 5b. Ensure requests table has resolution_summary column
    const [requestColumns] = await pool.query(`SHOW COLUMNS FROM requests LIKE 'resolution_summary'`);
    if (requestColumns.length === 0) {
        console.log('[Migration] Adding resolution_summary column to requests table...');
        await pool.query(`ALTER TABLE requests ADD COLUMN resolution_summary TEXT NULL`);
    }

    // 5c. Ensure requests table has feedback_status, feedback_comment, rework_count columns
    const [feedbackStatusCols] = await pool.query(`SHOW COLUMNS FROM requests LIKE 'feedback_status'`);
    if (feedbackStatusCols.length === 0) {
        console.log('[Migration] Adding feedback_status column to requests table...');
        await pool.query(`ALTER TABLE requests ADD COLUMN feedback_status VARCHAR(32) NOT NULL DEFAULT 'PENDING'`);
    }

    const [feedbackCommentCols] = await pool.query(`SHOW COLUMNS FROM requests LIKE 'feedback_comment'`);
    if (feedbackCommentCols.length === 0) {
        console.log('[Migration] Adding feedback_comment column to requests table...');
        await pool.query(`ALTER TABLE requests ADD COLUMN feedback_comment TEXT NULL`);
    }

    const [reworkCountCols] = await pool.query(`SHOW COLUMNS FROM requests LIKE 'rework_count'`);
    if (reworkCountCols.length === 0) {
        console.log('[Migration] Adding rework_count column to requests table...');
        await pool.query(`ALTER TABLE requests ADD COLUMN rework_count INT NOT NULL DEFAULT 0`);
    }

    // 6. Seed specialist and demo user accounts (password '123456')
    const passwordHash = bcrypt.hashSync('123456', 10);

    const specialistUsers = [
        {
            name: 'Rahul Sharma',
            email: 'rahul@company.com',
            role: 'EMPLOYEE',
            department: 'Engineering',
            leave_balance: 8
        },
        {
            name: 'Priya Nair',
            email: 'priya.hr@company.com',
            role: 'HR_LEAD',
            department: 'HR',
            leave_balance: 12
        },
        {
            name: 'Arjun Patel',
            email: 'arjun.it@company.com',
            role: 'IT_LEAD',
            department: 'Engineering',
            leave_balance: 12
        },
        {
            name: 'Meera Sen',
            email: 'meera.proc@company.com',
            role: 'PROCUREMENT_LEAD',
            department: 'Finance',
            leave_balance: 12
        },
        {
            name: 'Administrator',
            email: 'admin@company.com',
            role: 'ADMIN',
            department: 'Executive Operations',
            leave_balance: 12
        }
    ];

    for (const u of specialistUsers) {
        await pool.query(`
            INSERT INTO users (name, email, password_hash, role, department, leave_balance, created_at)
            VALUES (?, ?, ?, ?, ?, ?, NOW())
            ON DUPLICATE KEY UPDATE
                role = VALUES(role),
                department = VALUES(department),
                leave_balance = IF(email = 'rahul@company.com', 8, leave_balance);
        `, [u.name, u.email, passwordHash, u.role, u.department, u.leave_balance]);
    }

    console.log('[Migration] Safe database migration & role setup completed successfully.');
}

module.exports = {
    runMigrations
};
