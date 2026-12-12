# Development Setup Guide

## Option 1 — Docker Compose (Recommended)

Docker Compose starts all 7 services (`db`, `redis`, `mailpit`, `api`, `worker`, `beat`, `frontend`), runs Alembic migrations, and seeds initial demo accounts and plans automatically.

### 1. Configure Environment
```bash
cp .env.example .env
```
The default Compose fallback variables work out of the box for local development.

### 2. Start All Services
```bash
docker compose up -d --build
```

### 3. Access Endpoints
- **Web App (Frontend):** `http://localhost:5173`
- **API Docs (Swagger):** `http://localhost:8000/docs`
- **Mailpit Email Inbox:** `http://localhost:8025`
- **PostgreSQL:** `localhost:5433` (inside Docker network: `db:5432`)
- **Redis:** `localhost:6379`

### 4. Run Backend Tests (Inside Docker API Container)
```bash
docker compose exec api pytest -v
```

---

## Option 2 — Local Manual Setup (Without Docker for App Processes)

### Prerequisites
- Python 3.12+
- Node.js 20+ / 22+
- PostgreSQL 16+
- Redis 7+

### 1. Backend
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate  |  Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
python -m scripts.seed
uvicorn app.main:app --reload --port 8000
```

### 2. Celery Worker & Beat (Separate Terminals)
```bash
cd backend
celery -A app.core.celery_app worker --loglevel=info
celery -A app.core.celery_app beat --loglevel=info
```

### 3. Frontend
```bash
cd frontend
npm install
npm run dev
```
