const { Pool } = require('pg');

// Pool allows multiple concurrent DB connections
const pool = new Pool({
  host: process.env.PG_HOST || 'localhost',
  port: process.env.PG_PORT || 5432,
  user: process.env.PG_USER || 'postgres',
  password: process.env.PG_PASSWORD || 'password',
  database: process.env.PG_DB || 'urlshortener',
});

// Auto-create the urls table on first start
pool.query(`
  CREATE TABLE IF NOT EXISTS urls (
    id          SERIAL PRIMARY KEY,
    short_code  VARCHAR(10) UNIQUE NOT NULL,
    original_url TEXT NOT NULL,
    clicks      INTEGER DEFAULT 0,
    created_at  TIMESTAMP DEFAULT NOW()
  )
`).then(() => {
  console.log('PostgreSQL connected. Table ready.');
}).catch((err) => {
  console.error('PostgreSQL connection error:', err.message);
});

module.exports = pool;
