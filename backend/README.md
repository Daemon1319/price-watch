# PriceWatch Backend

Spring Boot 4 (Java 21) REST API for Uniqlo variant price & stock tracking.

## Stack

Java 21 · Spring Boot 4 · Spring Security (`HttpOnly` JWT cookie) · Spring Data JPA · PostgreSQL 18+ · Flyway · Bucket4j (in-memory) · Spring Mail

## Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/v1/auth/register` | Create account & set `pw_session` cookie |
| `POST` | `/api/v1/auth/login` | Sign in & set `pw_session` cookie |
| `GET` | `/api/v1/auth/me` | Current authenticated user |
| `POST` | `/api/v1/auth/logout` | Clear `pw_session` cookie |
| `GET` | `/api/v1/tracked-items` | List tracked items (paginated) |
| `POST` | `/api/v1/tracked-items` | Track a Uniqlo URL (`colorCode` + `sizeCode`) |
| `GET` | `/api/v1/tracked-items/{id}` | Get tracked item |
| `PATCH` | `/api/v1/tracked-items/{id}` | Update threshold, restock-only, or status |
| `DELETE` | `/api/v1/tracked-items/{id}` | Stop tracking |
| `GET` | `/api/v1/products/variants?url=` | List Uniqlo colors & sizes for a product URL |
| `GET` | `/api/v1/products/{id}` | Product snapshot |
| `GET` | `/api/v1/products/{id}/price-history` | Paginated price history |
| `POST` | `/api/v1/products/{id}/check` | Refresh one product immediately |
| `POST` | `/api/v1/products/check-all` | Refresh all active tracked products |
| `POST` | `/api/v1/products/{id}/reenable-checks` | Reset failure count after scrape errors |
| `GET` | `/api/v1/dashboard/summary` | Dashboard stats & recent price drops |
| `GET/POST` | `/api/v1/cron/check-products` | Cron check (`Authorization: Bearer <CRON_SECRET>`) |
| `GET` | `/up` | Health check (`200 OK`) |
