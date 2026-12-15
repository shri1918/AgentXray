# Centralized Deployment Guide

For multi-user team deployments, configure AgentXray with PostgreSQL (`asyncpg`), strict CORS origins, and a strong `JWT_SECRET_KEY`.

## Environment Configuration (`backend/.env`)

```env
APP_ENV=production
DEBUG=false
DATABASE_URL=postgresql+asyncpg://agentxray:strong_password@db.internal:5432/agentxray
JWT_SECRET_KEY=<32+ byte random secret>
CORS_ORIGINS=["https://xray.your-domain.com"]
RATE_LIMIT_PER_MINUTE=600
```

## Run Database Migrations

```bash
cd backend
pip install -r requirements.txt asyncpg
alembic upgrade head
uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1
```

> Note: Single-worker mode uses `InMemoryEventBroker`. For multi-worker or horizontally scaled API replicas, implement the `EventBroker` protocol in `app/services/broker.py` backed by Redis Pub/Sub.
