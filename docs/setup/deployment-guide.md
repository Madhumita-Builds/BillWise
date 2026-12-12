# Deployment Guide (Render + Vercel)

BillWise separates its **React SPA (`frontend/`)** and **FastAPI + PostgreSQL + Redis backend (`backend/`)** so you can deploy both with free-tier cloud hosting.

## Step 1 — Deploy Backend on Render (using `render.yaml`)

1. Sign in to [Render](https://render.com) with your GitHub account (`Madhumita-Builds/BillWise`).
2. Click **New → Blueprint** and select the `Madhumita-Builds/BillWise` repository.
3. Render automatically detects `render.yaml` and provisions:
   - `billwise-db` (PostgreSQL)
   - `billwise-redis` (Redis / Key Value)
   - `billwise-api` (FastAPI + Alembic migrations + seed data)
4. Wait for `billwise-api` to finish deploying and copy its URL (e.g., `https://billwise-api.onrender.com`).
5. Verify it by opening `https://billwise-api.onrender.com/api/health`.

> **Note on `DATABASE_URL`:** Render's `connectionString` starts with `postgresql://`. If SQLAlchemy async requires `postgresql+asyncpg://`, update `DATABASE_URL` in Render's environment tab or ensure `postgresql+asyncpg://` is used.

## Step 2 — Deploy Frontend on Vercel

1. Sign in to [Vercel](https://vercel.com) with your GitHub account and import `Madhumita-Builds/BillWise`.
2. Set **Root Directory** to `frontend`.
3. Add the Environment Variable:
   - `VITE_API_URL` = `https://billwise-api.onrender.com/api` *(use your actual Render API URL)*
4. Click **Deploy**. `frontend/vercel.json` handles React Router SPA routes (`/pricing`, `/login`, `/dashboard`, `/staff`, `/admin`).
5. Copy your live Vercel URL (e.g., `https://billwise-demo.vercel.app`).

## Step 3 — Update Backend `CORS_ORIGINS`

1. In Render → `billwise-api` → **Environment**, set:
   - `CORS_ORIGINS` = `https://billwise-demo.vercel.app,http://localhost:5173`
2. Save changes so Render restarts `billwise-api` with your Vercel URL allowed.

## Step 4 — Add the Live Demo Link to `README.md`

Once your Vercel site loads cleanly, add a Live Demo badge/link at the top of `README.md` pointing to your deployed URL.
