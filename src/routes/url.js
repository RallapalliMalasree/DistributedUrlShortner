const express = require('express');
const router = express.Router();
const { shortenUrl, redirectUrl, getStats } = require('../controllers/urlController');

// POST /api/shorten       — submit a long URL to shorten
router.post('/shorten', shortenUrl);

// GET  /api/stats/:code   — get click count + metadata for a short code
router.get('/stats/:shortCode', getStats);

// GET  /:code             — redirect to original URL (used at root level)
router.get('/:shortCode', redirectUrl);

module.exports = router;
