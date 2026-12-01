const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'enterprise_workflow',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0
});

// Helper function to test database connectivity
async function testConnection() {
    try {
        const connection = await pool.getConnection();
        console.log(`[x] MySQL Database Connected successfully to '${process.env.DB_NAME}' on ${process.env.DB_HOST}`);
        
        const [rows] = await connection.query('SELECT 1 + 1 AS solution');
        const [users] = await connection.query('SELECT COUNT(*) AS count FROM users');
        const [requests] = await connection.query('SELECT COUNT(*) AS count FROM requests');
        
        console.log(`[x] Database Verification: Active Users: ${users[0].count} | Historical Requests: ${requests[0].count}`);
        connection.release();
        return true;
    } catch (error) {
        console.error('[!] MySQL Connection Error:', error.message);
        throw error;
    }
}

// If executed directly, run the connection test
if (require.main === module) {
    testConnection()
        .then(() => process.exit(0))
        .catch(() => process.exit(1));
}

module.exports = {
    pool,
    testConnection
};
