# Setup Guide

## Prerequisites
- Node.js 20 or later
- Docker + Docker Compose (recommended), or a local Postgres 14+ instance

## 1. Install dependencies
```bash
npm install
```

## 2. Start PostgreSQL

**Option A — Docker (recommended):**
```bash
docker compose up -d
```
Starts Postgres 16 on `localhost:5432`, database `delivery_platform`, user
`delivery`, password `delivery` — matching `.env.example` exactly, so no
further config is needed for local dev.

**Option B — existing local Postgres install:**
```sql
CREATE USER delivery WITH PASSWORD 'delivery' CREATEDB;
CREATE DATABASE delivery_platform OWNER delivery;
```
Then adjust `DATABASE_URL` in `.env` if your host/port differ from the
defaults.

## 3. Configure environment
```bash
cp .env.example .env
```
Replace `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` with real random
values before anything beyond local development:
```bash
openssl rand -base64 48
```
Everything else in `.env.example` works as-is for local dev.

## 4. Run migrations
```bash
npm run db:migrate:dev
```
This applies `src/db/migrations/0000_faithful_joseph.sql` (the full schema —
14 tables, all indexes/FKs/constraints) against your database. Safe to
re-run; Drizzle tracks applied migrations in a `drizzle` schema it creates
automatically.

If you change `src/db/schema/*.ts`, regenerate the migration with:
```bash
npm run db:generate
```
This produces a new SQL file under `src/db/migrations/` — review it before
applying, same as you would a Rails/Django/Prisma migration.

## 5. Seed demo data
```bash
npm run db:seed
```
Safe to re-run — it upserts by unique key (email/pincode/code) rather than
duplicating rows. Creates:

**Zones:** North Chennai (`CHN-N`), South Chennai (`CHN-S`), Central Chennai (`CHN-C`)

**Areas (pincode → zone):**
| Pincode | Area | Zone |
|---|---|---|
| 600040 | Anna Nagar | North |
| 600011 | Perambur | North |
| 600020 | Adyar | South |
| 600042 | Velachery | South |
| 600017 | T Nagar | Central |
| 600008 | Egmore | Central |

**Rate cards:** one active card per (B2B/B2C × intra/inter-zone) combination.
**COD rule:** 2% surcharge, ₹10 minimum, ₹100 maximum.

**Demo accounts** (local dev only — never use these in production):
| Role | Email | Password | Notes |
|---|---|---|---|
| Admin | `admin@delivery.local` | `Admin@12345` | |
| Agent | `ravi.agent@delivery.local` | `Agent@12345` | North Chennai |
| Agent | `priya.agent@delivery.local` | `Agent@12345` | South Chennai |
| Agent | `arjun.agent@delivery.local` | `Agent@12345` | Central Chennai |
| Customer | `meena.customer@delivery.local` | `Customer@12345` | |
| Customer | `karthik.customer@delivery.local` | `Customer@12345` | |

## 6. Run the API
```bash
npm run dev
```
Listens on `http://localhost:4000` by default (`PORT` in `.env`).
Confirm with:
```bash
curl http://localhost:4000/health
```

## 7. Try it end to end

```bash
# Log in as the seeded customer
curl -s -X POST http://localhost:4000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"meena.customer@delivery.local","password":"Customer@12345"}'
# → copy the accessToken from the response

TOKEN="<paste accessToken here>"

# Preview a price quote
curl -s -X POST http://localhost:4000/api/v1/pricing/quote \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"pickupPincode":"600040","dropPincode":"600011","lengthCm":20,"breadthCm":15,"heightCm":10,"actualWeightKg":1,"orderType":"B2C","paymentType":"PREPAID"}'

# Create the order (auto-assigns a nearby agent by default)
curl -s -X POST http://localhost:4000/api/v1/orders \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"pickupAddress":"12 Anna Nagar 2nd Ave","dropAddress":"45 Perambur High Rd","pickupPincode":"600040","dropPincode":"600011","lengthCm":20,"breadthCm":15,"heightCm":10,"actualWeightKg":1,"orderType":"B2C","paymentType":"PREPAID","autoAssign":true}'
```
See `docs/api.md` for the complete endpoint reference and `docs/testing.md`
for the full lifecycle walkthrough (agent status updates → failure →
reschedule).

## 8. Run the frontend

In a second terminal:
```bash
cd frontend
npm install
npm run dev
```
Vite serves the app on `http://localhost:5173` and proxies API calls to
the backend on `http://localhost:4000` (`CORS_ORIGIN` in `.env` must match
this origin, which it does by default). Log in with any of the demo
accounts above.

## Production build

**Backend:**
```bash
npm run build      # compiles TypeScript to dist/
npm run db:migrate # runs migrations against DATABASE_URL (compiled version)
npm start           # runs dist/server.js
```

**Frontend:**
```bash
cd frontend
npm run build       # type-checks and builds static assets to frontend/dist/
npm run preview      # optional local smoke test of the production build
```
`frontend/dist/` is a static bundle — serve it from any static host or
CDN, pointed at the deployed backend's URL.

## Deploying (Render/Railway/similar)

This project has not been deployed anywhere as part of this submission —
these are setup instructions for doing so, not a record of a live
deployment.

**Backend:**
1. Provision a managed Postgres instance; set `DATABASE_URL` accordingly.
2. Set `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` to strong random values.
3. Set `NODE_ENV=production` and `CORS_ORIGIN` to your actual frontend origin.
4. Build command: `npm install && npm run build && npm run db:migrate`
5. Start command: `npm start`

**Frontend:**
1. Set `VITE_API_BASE_URL` (a Vite build-time env var, separate from the
   backend's `.env`) to your deployed backend's `/api/v1` URL — it defaults
   to the relative path `/api/v1`, which only works if the frontend is
   served from the same origin as the API.
2. Build command: `cd frontend && npm install && npm run build`
3. Serve `frontend/dist/` as a static site (Vercel, Netlify, Render static
   site, S3 + CloudFront, etc.), or from the backend behind a reverse proxy.

## Troubleshooting

**`ECONNREFUSED 127.0.0.1:5432`** — Postgres isn't running. If using Docker,
`docker compose up -d` and wait a few seconds for the healthcheck to pass.

**`Invalid environment configuration`** on boot — one of the required env
vars in `.env` is missing or too short (JWT secrets must be 16+ characters).
Check the printed `fieldErrors` for specifics.

**Migration says relation already exists** — you likely ran
`db:migrate:dev` against a database that already has these tables from a
previous run of a different schema version. Drop and recreate the database,
or resolve the specific conflicting table manually.

**Seed script says "account already exists"** — it doesn't; it silently
skips existing rows. If you want a truly fresh dataset, truncate the
relevant tables first (see `docs/testing.md` for the exact commands used
during development).
