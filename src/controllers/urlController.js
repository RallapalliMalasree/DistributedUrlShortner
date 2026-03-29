const pool = require('../db/postgres');
const { getCachedUrl, setCachedUrl } = require('../services/cacheService');
const { generateShortCode } = require('../services/idGenerator');

// POST /api/shorten — accepts a long URL, returns a short URL
async function shortenUrl(req, res) {
  const { originalUrl } = req.body;

  if (!originalUrl) {
    return res.status(400).json({ error: 'originalUrl is required' });
  }

  // Basic URL format validation
  try {
    new URL(originalUrl);
  } catch {
    return res.status(400).json({ error: 'Invalid URL format' });
  }

  try {
    // If this URL was already shortened, return the existing short code
    const existing = await pool.query(
      'SELECT short_code FROM urls WHERE original_url = $1',
      [originalUrl]
    );
    if (existing.rows.length > 0) {
      const code = existing.rows[0].short_code;
      return res.json({
        shortUrl: `${process.env.BASE_URL}/${code}`,
        shortCode: code,
        message: 'URL already shortened'
      });
    }

    // Generate a unique short code (retry on collision)
    let shortCode;
    let isUnique = false;
    while (!isUnique) {
      shortCode = generateShortCode();
      const collision = await pool.query(
        'SELECT id FROM urls WHERE short_code = $1',
        [shortCode]
      );
      isUnique = collision.rows.length === 0;
    }

    // Persist to PostgreSQL
    await pool.query(
      'INSERT INTO urls (short_code, original_url) VALUES ($1, $2)',
      [shortCode, originalUrl]
    );

    // Warm the cache immediately so first redirect is fast
    await setCachedUrl(shortCode, originalUrl);

    res.status(201).json({
      shortUrl: `${process.env.BASE_URL}/${shortCode}`,
      shortCode,
      originalUrl
    });
  } catch (err) {
    console.error('shortenUrl error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
}

// GET /:shortCode — redirects to the original URL
async function redirectUrl(req, res) {
  const { shortCode } = req.params;

  try {
    // Step 1: Check Redis cache (fast path)
    let originalUrl = await getCachedUrl(shortCode);

    if (!originalUrl) {
      // Step 2: Cache miss — query PostgreSQL
      const result = await pool.query(
        'SELECT original_url FROM urls WHERE short_code = $1',
        [shortCode]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Short URL not found' });
      }

      originalUrl = result.rows[0].original_url;

      // Populate cache so next request skips the DB
      await setCachedUrl(shortCode, originalUrl);
    }

    // Increment click counter asynchronously (fire and forget)
    // We don't await this so the redirect is instant
    pool.query(
      'UPDATE urls SET clicks = clicks + 1 WHERE short_code = $1',
      [shortCode]
    ).catch(() => {});

    res.redirect(301, originalUrl);
  } catch (err) {
    console.error('redirectUrl error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
}

// GET /api/stats/:shortCode — returns click count and metadata
async function getStats(req, res) {
  const { shortCode } = req.params;

  try {
    const result = await pool.query(
      'SELECT short_code, original_url, clicks, created_at FROM urls WHERE short_code = $1',
      [shortCode]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Short URL not found' });
    }

    const row = result.rows[0];
    res.json({
      shortCode: row.short_code,
      shortUrl: `${process.env.BASE_URL}/${row.short_code}`,
      originalUrl: row.original_url,
      clicks: row.clicks,
      createdAt: row.created_at
    });
  } catch (err) {
    console.error('getStats error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = { shortenUrl, redirectUrl, getStats };
