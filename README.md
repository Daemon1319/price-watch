# PriceWatch

Uniqlo price & stock tracker built with **Spring Boot 4 (Java 21)** + **Next.js 16**, packaged as a single container for **Vercel** (just like `SalesTrack`).

| Path | What |
|------|------|
| [`backend/`](./backend) | Spring Boot REST API, Uniqlo variant scraper, cookie JWT auth, email alerts |
| [`frontend/`](./frontend) | Next.js static UI served on the same origin by Spring Boot in production |
| [`Dockerfile.vercel`](./Dockerfile.vercel) | Single-container build (Next.js + Spring Boot on port `8080`) |
| [`DEPLOYMENT.md`](./DEPLOYMENT.md) | Step-by-step Vercel Container deployment guide |

## Architecture (Simplified)

- **Only 2 external services in production**: **PostgreSQL 18+** (Neon) + **SMTP** (Brevo/Mailgun/Gmail). No Redis, no RabbitMQ, no ShedLock, no outbox relay worker.
- **Same-origin single-cookie auth**: One `HttpOnly` signed `pw_session` JWT cookie (`SameSite=Lax`), zero `localStorage` tokens or refresh-token rotation tables.
- **Direct scraping & alerts**: Scrapes run directly on Java 21 virtual threads via Vercel Cron (`/api/v1/cron/check-products`) or instant manual **Refresh now** buttons.

## Local Development

```bash
# 1. Start Postgres (5433) + MailHog (1025 / UI on 8025)
docker compose up -d

# 2. Start Spring Boot API on http://localhost:8080
cd backend
./mvnw spring-boot:run

# 3. Start Next.js dev server on http://localhost:3000
cd ../frontend
npm install
npm run dev
```
