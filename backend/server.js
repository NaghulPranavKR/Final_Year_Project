const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const { testConnection } = require('./config/db');
const { runMigrations } = require('./config/migrate');
const authRoutes = require('./routes/authRoutes');
const requestRoutes = require('./routes/requestRoutes');
const { startWorkflowMonitor } = require('./services/workflowMonitor');

const app = express();
const PORT = process.env.PORT || 5000;

// Process-level crash guards
process.on('uncaughtException', (err) => {
    console.error('[Uncaught Exception]', err.message, err.stack);
});
process.on('unhandledRejection', (reason, promise) => {
    console.error('[Unhandled Rejection at]', promise, 'reason:', reason);
});

// Enable Cross-Origin Resource Sharing
app.use(cors());

// Parse incoming JSON requests
app.use(express.json());

// Root health check endpoint
app.get('/', (req, res) => {
    res.json({
        service: 'Enterprise Workflow Automation Backend',
        status: 'running',
        port: PORT,
        timestamp: new Date().toISOString()
    });
});

// Mount modular API routers
app.use('/api/auth', authRoutes);
app.use('/api', requestRoutes);

// Global Error Handler
app.use((err, req, res, next) => {
    console.error('[Unhandled Server Error]', err);
    res.status(500).json({ error: 'Internal server error', details: err.message });
});

// Start Express Server
async function startServer() {
    try {
        // 1. Verify MySQL connection
        await testConnection();

        // 2. Safely run schema and state migrations
        await runMigrations();

        // 3. Start Express listener
        const server = app.listen(PORT, () => {
            console.log(`[x] Backend Server listening on http://localhost:${PORT}`);
            console.log(`[x] ML Service Target: ${process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000'}`);
            console.log(`[x] Groq LLM Key Configured: ${process.env.GROQ_API_KEY ? 'Yes' : 'No'}`);
            
            // 4. Launch background Workflow Monitor (Polling active PROCESSING tickets every 5s)
            startWorkflowMonitor(5000);
        });

        return server;
    } catch (err) {
        console.error('[Fatal Error] Failed to start backend server:', err.message);
        process.exit(1);
    }
}

if (require.main === module) {
    startServer();
}

module.exports = {
    app,
    startServer
};
