require('dotenv').config();

const express = require('express');
const urlRoutes = require('./routes/url');

const app = express();

// Parse incoming JSON request bodies
app.use(express.json());

// Health check endpoint — used by Docker/load balancer to verify the service is up
app.get('/health', (req, res) => {
  res.json({ status: 'ok', pid: process.pid });
});

// Mount API routes under /api prefix (e.g. /api/shorten, /api/stats/:code)
app.use('/api', urlRoutes);

// Mount redirect route at root level (e.g. /:shortCode → redirect)
app.use('/', urlRoutes);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`URL Shortener API running on port ${PORT} (PID: ${process.pid})`);
});
