# Development setup

For the seven-service stack, follow the [PowerShell quick start](../../README.md#quick-start). For populated screenshots and demonstrations use the [isolated demo](../../README.md#isolated-demo). For tests use the [disposable PostgreSQL project](../../README.md#testing). Running pytest against the active application database can cancel subscriptions.

## Local portal accounts

Use a fresh isolated volume for an interactive walkthrough. Before the first seed, set `DEMO_ADMIN_PASSWORD`, `DEMO_STAFF_PASSWORD` and `DEMO_CUSTOMER_PASSWORD` in the private root `.env`. Generate a different random value for each with a password manager, preferably 24 to 48 ASCII characters. Keep the values out of source control, browser builds and screenshots.

Sign in locally as `admin@billwise.com`, `staff@billwise.com` or `customer@billwise.com` using the corresponding value. These are fictional identifiers. Blank settings generate unknown random passwords. Re-running the seed never changes existing account passwords. Use a fresh Compose project to try new credentials without replacing data. Optional email shortcuts only prefill the identifier.

| Configuration | Behavior |
| --- | --- |
| Development, `DEMO_MODE=false` | Interactive local work, fake gateway by default. |
| Development, `DEMO_MODE=true` | Interactive demo, restricted mail hosts, protected accounts, no provider callbacks. |
| Production, `DEMO_MODE=true` | Isolated read-only public demo. Only configured portal accounts may sign in. |
| Production, `DEMO_MODE=false` | No demo seed or shared account access. Provision users separately. |

With Docker use `FRONTEND_URL=http://localhost:5173` for Mailpit links. Register a separate fictional customer to test recovery. Email links carry a one-time value in the URL fragment. The page reads and clears the fragment before submission. Verification expires in 24 hours and recovery in 30 minutes.

## Run the application processes locally

Use Python 3.12, Node.js 22, PostgreSQL 16 and Redis 7. Start with an empty local database and a dedicated queue. If using Docker for infrastructure only, configure the root `.env` as in the quick start and run the following from the repository root.

```powershell
docker compose up -d --wait db redis mailpit
```

For host processes, set `DATABASE_URL` in your private root `.env` to an async SQLAlchemy PostgreSQL URL using the `postgresql+asyncpg` driver, your local credentials, host `localhost`, port `5433` and the chosen development database. Set `SMTP_HOST=localhost`, `SMTP_PORT=1025` and `SMTP_USE_TLS=false`. Restore `SMTP_HOST=mailpit` before switching back to the full Compose stack.

### API

In a PowerShell terminal, create a virtual environment. Verify the database target before migrations and seeding.

```powershell
Set-Location backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\python.exe -m scripts.seed
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Check [API readiness](http://localhost:8000/health/ready) and [Swagger UI](http://localhost:8000/docs).

### Worker and scheduler

Use separate terminals starting in `backend` with the same Redis configuration as the API. Celery reads `REDIS_URL` from the process environment and defaults to local port 6379, database 0. On Windows, prefer the full Compose quick start. The following commands assume a POSIX environment with an activated backend virtual environment. Keep a single Beat instance per queue.

```bash
celery -A app.core.celery_app worker --loglevel=info
```

```bash
celery -A app.core.celery_app beat --loglevel=info
```

### Frontend

From the repository root in another terminal, start [Vite](../../frontend/vite.config.js). Its development server proxies `/api` to port 8000.

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev
```

Open [BillWise](http://localhost:5173) and [Mailpit](http://localhost:8025). Stop each foreground process with Ctrl+C, then run `docker compose down` from the root to stop local infrastructure without removing the database volume.
