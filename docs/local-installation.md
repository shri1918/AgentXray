# Local Installation Guide

AgentXray runs completely locally with SQLite (`aiosqlite`) and an in-memory WebSocket broadcaster—no Docker, Redis, PostgreSQL, or paid API keys required.

## Prerequisites
- Python 3.11+
- Node.js 20+ and npm

## 1. Backend Setup

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

## 2. Frontend Setup

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`, register an account, create a project, and copy your `ax_live_*` API key.

## 3. One-Command Dev Runner

```bash
./scripts/dev.sh
```
