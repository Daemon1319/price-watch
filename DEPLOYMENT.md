# Vercel Deployment (Container Runtime)

Deploy from the **PriceWatch repository root** with the **Container** framework preset — just like `SalesTrack`. `Dockerfile.vercel` statically exports Next.js (`frontend/`) and packages Spring Boot (`backend/`) into one Linux container on port `8080`. Spring Boot serves both the UI and `/api/v1/*` on the **same origin**, so no CORS, cross-site cookies, Redis, or RabbitMQ are needed.

Official runtime docs: https://vercel.com/docs/functions/runtimes/container

## Switching your existing Vercel project (`price-watch-meow`)

If your Vercel project currently points at `frontend/`:

1. Open **Vercel Dashboard → Project → Settings → General**.
2. Clear **Root Directory** (leave blank / `.` so it builds from the repository root).
3. Change **Framework Preset** to **Container** (ensure **Build & Development Settings** has no Next.js build/output overrides).
4. Remove any old `NEXT_PUBLIC_API_BASE_URL` environment variable — same-origin relative URLs (`/api/v1/...`) are used automatically.

## Production Environment Variables

Add these in **Vercel → Settings → Environment Variables** (Production):

| Variable | Description |
| --- | --- |
| `SPRING_DATASOURCE_URL` | Neon PostgreSQL JDBC URL (`jdbc:postgresql://<host>/<db>?sslmode=require`) |
| `SPRING_DATASOURCE_USERNAME` | Neon database username |
| `SPRING_DATASOURCE_PASSWORD` | Neon database password |
| `JWT_SECRET` | Base64-encoded secret (≥ 32 random bytes, e.g. `openssl rand -base64 32`) |
| `CRON_SECRET` | Random secret string; Vercel Cron sends `Authorization: Bearer <CRON_SECRET>` automatically |
| `SPRING_MAIL_HOST` | SMTP host (e.g. `smtp-relay.brevo.com`) |
| `SPRING_MAIL_PORT` | SMTP port (`587`) |
| `SPRING_MAIL_USERNAME` | SMTP username |
| `SPRING_MAIL_PASSWORD` | SMTP password / key |
| `MAIL_FROM` | Verified sender email address |

`SPRING_PROFILES_ACTIVE=prod` and `PORT=8080` are already configured inside `Dockerfile.vercel`. HikariCP is capped at `DB_POOL_SIZE=3` (`minimum-idle=0`) so serverless instances don't exhaust Neon connections, and Flyway automatically applies pending migrations (including `V10__simplify_drop_refresh_tokens.sql`) on boot.

## Scheduled Price Checks

Vercel containers scale to zero when idle, so background threads don't run while sleeping. Price checks happen two ways:

1. **Automatic Cron (`/api/v1/cron/check-products`)**: `vercel.json` schedules a daily Vercel Cron (`0 4 * * *`, compatible with Vercel Hobby). If you want more frequent checks (e.g. every 4 hours) on Hobby, point a free scheduler like [cron-job.org](https://cron-job.org) at `GET https://<your-app>.vercel.app/api/v1/cron/check-products` with header `Authorization: Bearer <CRON_SECRET>`.
2. **Instant Manual Checks**: Click **Refresh now** on an item or **Refresh all prices** on `/items` to scrape Uniqlo synchronously and update prices immediately.

## Post-Deploy Verification

1. `GET /up` returns `200 OK` and `/` serves the PriceWatch login screen.
2. Sign in or register — confirm `pw_session` cookie is `HttpOnly`, `Secure`, and `SameSite=Lax`, and reloading `/` stays signed in via `/api/v1/auth/me`.
3. Paste a Uniqlo product URL on `/items`, pick color + size, and click **Start tracking**.
4. Test `curl -H "Authorization: Bearer $CRON_SECRET" https://<your-app>.vercel.app/api/v1/cron/check-products` → returns `{"checked": ...}`.
