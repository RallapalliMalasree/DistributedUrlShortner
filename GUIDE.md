# Distributed URL Shortener — Complete Beginner's Guide

---

## What Does This Project Do? (In Simple Words)

Imagine you have a very long website link like:
```
https://www.amazon.com/dp/B09G9HD6PD/ref=sr_1_1?keywords=laptop&qid=1234567890
```

This project turns it into a short link like:
```
http://localhost/aB3xYz
```

When someone clicks the short link, they automatically get sent to the original long link.
That's it. That's the whole idea.

The word **"Distributed"** means instead of one server doing all the work,
we have **3 servers sharing the work** so the app can handle more users at once.

---

## The Big Picture — How It All Connects

```
YOU (browser or curl)
        ↓
    NGINX (the doorman)
    "Which server is least busy? I'll send you there."
        ↓
  ┌─────┬─────┬─────┐
  API1  API2  API3     ← 3 identical servers sharing the work
  └─────┴─────┴─────┘
        ↓
   REDIS (sticky notes)
   "I remember this URL from 5 minutes ago, here you go!"
        ↓  (only if Redis doesn't know)
  POSTGRESQL (the filing cabinet)
  "Let me look this up in my permanent records..."
```

---

## What is Base62? (And Why Not Just Use Numbers?)

### The Problem
Every short URL needs a unique code like `aB3xYz`.
We need millions of these codes, and they should be SHORT.

### What is Base62?
Think of it like a numbering system.

- **Base10** (normal numbers) uses 10 symbols: `0 1 2 3 4 5 6 7 8 9`
- **Base62** uses 62 symbols: `a b c ... z A B C ... Z 0 1 2 ... 9`

By using MORE symbols per position, you can represent MORE values with FEWER characters.

### Real Example
| Length | Base10 (only digits) | Base62 (letters + digits) |
|--------|----------------------|---------------------------|
| 6 chars | 10^6 = **1 million** codes | 62^6 = **56 billion** codes |

So with just 6 characters, Base62 gives us **56,000 times more** unique codes than plain numbers.

### Why Not Just Use Numbers?
- `http://localhost/748291` — looks like a random number, ugly
- `http://localhost/aB3xYz` — short, clean, doesn't look like anything meaningful

### Real World Comparison
- **bit.ly** uses Base62 → links like `bit.ly/3xKpQm`
- **YouTube** uses Base64 (similar) → video IDs like `dQw4w9WgXcQ`
- **Twitter** uses numeric IDs internally but Base62 for short URLs

---

## Every File Explained Simply

---

### `src/index.js` — The Front Door of the App

**What it is:** The first file that runs when the app starts.

**Simple analogy:** Think of a restaurant. This file is the front door and the host.
It opens the restaurant (starts the server), sets the rules (middleware),
and points customers to the right table (routes).

**What it does:**
- Starts the web server on a port (like opening a shop on port 3000)
- Says "accept JSON data from requests"
- Connects the URL routes to the app
- Prints "Server running" so you know it started

**Why we need it:** Every app needs a starting point. Without this, nothing runs.

---

### `src/routes/url.js` — The Menu

**What it is:** A list of all available API endpoints (actions the app can perform).

**Simple analogy:** Like a restaurant menu. It lists what you can order and which chef (controller) makes it.

**What it does:**
```
POST /api/shorten      → "I want to shorten this URL"
GET  /api/stats/:code  → "Show me how many clicks this short URL got"
GET  /:code            → "Take me to the original URL"
```

**Why we need it:** Keeps the "what URLs exist" separate from "what those URLs do".
Clean, organized, easy to read.

---

### `src/controllers/urlController.js` — The Brain

**What it is:** Contains the actual logic — what happens when you hit each endpoint.

**Simple analogy:** The chef in a restaurant. The menu (routes) says "pizza is available",
but the chef (controller) actually makes the pizza.

**What it does:**

**`shortenUrl` function:**
1. Check — did someone already shorten this exact URL? If yes, return existing code.
2. Generate a random 6-character Base62 code
3. Make sure that code isn't already taken (collision check)
4. Save it to PostgreSQL permanently
5. Also save it to Redis cache for fast future lookups
6. Return the short URL to the user

**`redirectUrl` function:**
1. Someone visits `http://localhost/aB3xYz`
2. Check Redis first (fast) — do we know this code?
3. If not in Redis, check PostgreSQL (slower but reliable)
4. Add 1 to the click counter (quietly, without slowing down the redirect)
5. Send the user to the original URL

**`getStats` function:**
1. Look up the short code in PostgreSQL
2. Return the original URL, click count, and when it was created

**Why we need it:** This is where all decisions happen. Separating it from routes
makes the code easier to test and change.

---

### `src/services/idGenerator.js` — The Code Maker

**What it is:** One small job — create random short codes.

**Simple analogy:** Like a lottery ball machine. Every time you call it,
it picks 6 random characters from the Base62 alphabet.

**What it does:**
- Has a string of 62 characters (a-z, A-Z, 0-9)
- Randomly picks 6 of them
- Returns the result e.g. `xK9mPq`

**Why we need it:** Keeps the "how to make a code" logic in one place.
If you ever want to change code length from 6 to 8, you only change it here.

---

### `src/services/cacheService.js` — The Sticky Notes

**What it is:** A helper that reads and writes to Redis (the fast memory store).

**Simple analogy:** Sticky notes on your desk. Instead of going to the filing cabinet
(PostgreSQL) every single time, you put a sticky note on your desk for things you
look up often. After 1 hour the sticky note falls off (TTL expires).

**What it does:**
- `getCachedUrl(code)` — check if this short code is on a sticky note
- `setCachedUrl(code, url)` — put a new sticky note for this code

**TTL (Time To Live) = 1 hour** — sticky notes auto-delete after 1 hour to save memory.

**Why we need it:** Without caching, every single click on a short URL would
query PostgreSQL. With 1 million clicks per day that would be slow and expensive.
Redis can handle millions of reads per second.

---

### `src/db/postgres.js` — The Filing Cabinet

**What it is:** Connection to PostgreSQL, the permanent database.

**Simple analogy:** A filing cabinet. Everything gets saved here permanently.
Even if you restart the app, all URLs are still there.

**What it does:**
- Opens a connection "pool" (multiple drawers open at once = handle multiple requests)
- Auto-creates the `urls` table on first start
- The table stores: short code, original URL, click count, creation date

**Why PostgreSQL?** It's reliable, handles complex queries, and data survives restarts.
Redis data can be lost on restart — PostgreSQL data does not.

**Why a connection pool?** If 100 people click short URLs at the same time,
you need 100 simultaneous database connections. A pool manages this automatically.

---

### `src/db/redis.js` — The Speed Layer

**What it is:** Connection to Redis, the fast in-memory store.

**Simple analogy:** RAM vs Hard Drive. PostgreSQL is like your hard drive (permanent but slower).
Redis is like RAM (fast but temporary).

**What it does:**
- Connects to the Redis server
- Exports the client so other files can use it

**Why Redis?**
- PostgreSQL query: ~5-10 milliseconds
- Redis lookup: ~0.1 milliseconds (50-100x faster)

For a URL shortener where redirects must be instant, this difference matters hugely.

---

### `Dockerfile` — The Packing Instructions

**What it is:** A recipe for packaging your app into a container.

**Simple analogy:** Like packing your entire kitchen into a box.
Anyone who gets the box can unpack it and have the exact same kitchen,
regardless of what their house looks like.

**What it does:**
1. Start with a clean Linux + Node.js environment
2. Copy your code into it
3. Install dependencies (`npm install`)
4. Define how to start the app (`node src/index.js`)

**Why we need it:** Without Docker, "it works on my computer but not yours" is a
constant problem. Docker makes the environment identical everywhere.

---

### `docker-compose.yml` — The Orchestra Conductor

**What it is:** Defines all 6 services and how they connect to each other.

**Simple analogy:** A conductor leading an orchestra. Each musician (service) knows
their instrument, but the conductor tells them when to start, in what order,
and how to play together.

**Services it manages:**
| Service | What it is |
|---------|------------|
| `postgres` | The permanent database |
| `redis` | The fast cache |
| `api1` | API server instance 1 |
| `api2` | API server instance 2 |
| `api3` | API server instance 3 |
| `nginx` | The load balancer |

**`depends_on`** — tells Docker "don't start the API until PostgreSQL and Redis are ready".
Like telling staff "don't open the restaurant until the kitchen is ready".

**Why we need it:** Without this, you'd have to start each service manually with
separate commands and configure how they find each other. This does it all in one file.

---

### `nginx/nginx.conf` — The Traffic Cop

**What it is:** Configuration for Nginx, which sits between users and your API servers.

**Simple analogy:** A traffic cop at a busy intersection.
All cars (requests) come to the cop first, and they direct each car to the
lane (server) with the least traffic.

**What it does:**
- Receives all incoming requests on port 80
- Decides which API server to forward each request to
- Uses `least_conn` strategy — sends to whichever server has fewest active connections

**`least_conn` vs Round Robin:**
- Round Robin: server1, server2, server3, server1, server2... (takes turns regardless)
- Least Conn: always picks whoever is least busy (smarter under uneven load)

**Why we need it:** If api1 is handling a slow request and api2 and api3 are free,
round robin might still send the next request to api1. Least conn sends it to api2 or api3.

---

### `package.json` — The App's ID Card

**What it is:** The identity and dependency list of your Node.js project.

**Simple analogy:** Like an ingredients list on a food package.
It tells Node.js what libraries to download and how to run the app.

**Key dependencies:**
| Package | What it does |
|---------|--------------|
| `express` | Web framework — handles HTTP requests/responses |
| `pg` | Connects to PostgreSQL |
| `redis` | Connects to Redis |
| `dotenv` | Reads `.env` config file |

---

### `.env` — The Secret Settings File

**What it is:** A file containing configuration values like passwords and hostnames.

**Simple analogy:** Like a keychain. You keep all your keys (passwords, settings) here,
separate from your code, so you never accidentally share them.

**Why it's not on GitHub:** If you pushed this to GitHub, your database password
would be public for the entire world to see. The `.gitignore` file prevents this.

---

### `.gitignore` — The "Don't Upload This" List

**What it is:** Tells Git which files to ignore when pushing to GitHub.

**What it ignores:**
- `node_modules/` — thousands of files, huge, easily re-downloaded with `npm install`
- `.env` — contains secrets
- `*.log` — log files, not useful to others
- `pg_data/` — your local database data

---

## Interview Questions & Answers

---

### Basic Questions

**Q: What is a URL shortener and why is it useful?**

A: A URL shortener takes a long URL and maps it to a short unique code.
When someone visits the short URL, they get redirected to the original long URL.
It's useful for sharing links in messages with character limits (Twitter),
making URLs readable, tracking click analytics, and hiding ugly URLs.

---

**Q: What does "distributed" mean in your project?**

A: Instead of having one server handle all requests, we run 3 identical API server
instances behind a load balancer (Nginx). Incoming traffic is spread across all 3 servers.
This means if one server is busy, the other two handle new requests.
It also means if one server crashes, the other two keep the app running.

---

**Q: How does the redirect work?**

A: When a user visits a short URL like `http://localhost/aB3xYz`:
1. The request hits Nginx, which forwards it to one of the 3 API servers
2. The API server extracts the short code `aB3xYz`
3. It checks Redis first — if the URL is cached, it redirects immediately
4. If not in Redis, it queries PostgreSQL for the original URL
5. It then stores the result in Redis for future requests
6. It returns an HTTP 301 redirect to the original URL

---

**Q: Why do you use both Redis and PostgreSQL? Why not just one?**

A: They serve different purposes.
PostgreSQL is the source of truth — data is permanent, survives restarts, supports complex queries.
Redis is a cache — extremely fast (100x faster than PostgreSQL) but data is temporary.
Using both gives us the best of both worlds: speed from Redis, reliability from PostgreSQL.
If Redis goes down, the app still works using PostgreSQL. If PostgreSQL goes down,
Redis still serves cached URLs.

---

**Q: What happens if two users shorten the same URL at the same time?**

A: The controller first checks if the URL already exists in PostgreSQL before generating a new code.
If it finds an existing entry, it returns the same short code to both users.
This deduplication prevents the same URL from having multiple short codes.

---

### Intermediate Questions

**Q: Why did you choose Base62 for generating short codes?**

A: Base62 uses 62 characters (a-z, A-Z, 0-9). With 6 characters, it gives 62^6 = ~56 billion
unique combinations. Compared to Base10 (digits only), which gives only 1 million combinations
with 6 digits, Base62 is far more space-efficient. The codes are also URL-safe — no special
characters that need encoding. Alternatives like Base64 include `+` and `/` which can cause
issues in URLs.

---

**Q: What is a cache and what is TTL?**

A: A cache is a temporary storage layer that stores results of expensive operations so they
can be served faster next time. In this project, Redis caches the short_code → original_url
mapping so we don't query PostgreSQL on every redirect.

TTL (Time To Live) is the expiry time for a cache entry. We set it to 3600 seconds (1 hour).
After 1 hour, the entry is automatically deleted from Redis. This prevents Redis from
filling up with data that may never be accessed again, and ensures stale data
eventually gets refreshed from the database.

---

**Q: What is a connection pool and why do you use one?**

A: A connection pool is a set of pre-opened database connections that are reused across
requests. Opening a new database connection takes time (~50-100ms). If 100 users make
requests simultaneously and each one opened a new connection, that's 100 connection
overhead costs. A pool keeps, say, 10 connections open and reuses them. Requests wait
their turn to use an available connection from the pool.

---

**Q: How does Nginx distribute load across your 3 API servers?**

A: Nginx uses the `least_conn` algorithm — it routes each new request to whichever
upstream server currently has the fewest active connections. This is more intelligent
than simple round-robin because it accounts for varying request processing times.
If api1 is handling a slow database query and api2 and api3 are idle,
the next request goes to api2 or api3, not api1.

---

**Q: What is a 301 vs 302 redirect? Which do you use and why?**

A:
- **301 Permanent Redirect** — tells the browser "this URL has permanently moved, remember it"
- **302 Temporary Redirect** — tells the browser "this URL has temporarily moved, ask again next time"

We use 301. For a URL shortener, the mapping between a short code and original URL doesn't
change, so 301 is correct. Browsers also cache 301 redirects, meaning repeat visitors
get redirected without even hitting our server, which reduces load.

---

**Q: How would you handle a collision in short code generation?**

A: The `idGenerator.js` generates a random 6-character Base62 code. After generating,
we query PostgreSQL to check if that code already exists. If it does (a collision),
we generate a new code and check again. This loop continues until we find a unique code.
With 56 billion possible codes, collisions are extremely rare, so the loop almost
never runs more than once. A more scalable alternative would be using a distributed
ID generator like Twitter's Snowflake algorithm.

---

### Advanced Questions

**Q: What are the failure points in this architecture and how would you handle them?**

A:
- **Redis goes down** — the app degrades gracefully. The `getCachedUrl` function catches errors
  and returns null, so requests fall back to PostgreSQL. Slightly slower but still works.
- **One API server goes down** — Nginx detects it and stops sending traffic to it.
  The other two servers continue serving requests.
- **PostgreSQL goes down** — this is the critical failure point. No new URLs can be shortened
  and uncached redirects fail. Solution: set up PostgreSQL replication with a primary and replica,
  and use automatic failover.
- **Nginx goes down** — total outage. Solution: run two Nginx instances with a floating IP
  (using keepalived) for high availability.

---

**Q: How would you scale this to handle millions of requests per day?**

A:
1. **Horizontal scaling** — add more API server instances, Nginx handles the load balancing
2. **Read replicas** — PostgreSQL read replicas to handle high read volume
3. **Redis cluster** — shard Redis across multiple nodes for higher cache capacity
4. **CDN** — put a CDN in front to cache redirects at edge locations globally
5. **Async analytics** — move click tracking to a message queue (like Kafka) so it doesn't
   slow down redirects
6. **Database sharding** — partition the URLs table across multiple databases by short code prefix

---

**Q: Why do you use Docker and Docker Compose?**

A: Docker solves the "works on my machine" problem. Each service runs in an isolated
container with its exact dependencies. Docker Compose orchestrates multiple containers —
defining how they connect, what order they start in, and environment variables.
Without Docker, setting up PostgreSQL, Redis, and 3 Node.js instances locally would
require manual installation and configuration on every machine. With Docker, it's
one command: `docker compose up`.

---

**Q: What is the difference between `docker compose up` and `docker compose up --build`?**

A: `docker compose up` starts containers using existing images (previously built).
`docker compose up --build` forces Docker to rebuild the images from the Dockerfile
before starting. You need `--build` when you've changed application code, because
the old image still has the old code baked in. For infrastructure changes (like
changing PostgreSQL version), you'd use `docker compose pull` instead.

---

**Q: How would you add rate limiting to prevent abuse?**

A: Rate limiting prevents a single user from making too many requests (e.g. shortening
10,000 URLs per second). Implementation options:
1. **Nginx rate limiting** — `limit_req_zone` in nginx.conf, easiest to add
2. **Redis-based rate limiting** — store a counter per IP address in Redis with a TTL.
   On each request, increment the counter. If it exceeds the limit (e.g. 100 per minute),
   return HTTP 429 Too Many Requests.
3. **API Gateway** — use AWS API Gateway or Kong which have built-in rate limiting

---

## Summary — One Line Per File

| File | One Line Summary |
|------|-----------------|
| `src/index.js` | Starts the server and connects everything together |
| `src/routes/url.js` | Lists all API endpoints and what handles them |
| `src/controllers/urlController.js` | The actual logic for shortening, redirecting, stats |
| `src/services/idGenerator.js` | Generates random Base62 short codes |
| `src/services/cacheService.js` | Read/write Redis cache with 1-hour expiry |
| `src/db/postgres.js` | Opens permanent database connection, creates table |
| `src/db/redis.js` | Opens fast in-memory cache connection |
| `Dockerfile` | Packages the app into a portable container |
| `docker-compose.yml` | Runs all 6 services together with one command |
| `nginx/nginx.conf` | Routes traffic across 3 API servers (load balancer) |
| `package.json` | Lists all Node.js dependencies |
| `.env` | Stores passwords and config (never uploaded to GitHub) |
| `.gitignore` | Tells Git what files to never upload |
