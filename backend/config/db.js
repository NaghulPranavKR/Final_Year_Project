const fs = require('fs');
const path = require('path');
const tls = require('tls');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const useSsl =
    String(process.env.DB_SSL || '').toLowerCase() === 'true' ||
    Boolean(process.env.DB_HOST && process.env.DB_HOST.includes('tidbcloud.com'));

const sslConfig = useSsl
    ? {
          minVersion: 'TLSv1.2',
          rejectUnauthorized: true,
          ca: process.env.DB_SSL_CA
              ? fs.readFileSync(process.env.DB_SSL_CA, 'utf8')
              : tls.rootCertificates,
          servername: process.env.DB_HOST || undefined
      }
    : undefined;

const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 4000,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'enterprise_workflow',
    ssl: sslConfig,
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
