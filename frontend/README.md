# PriceWatch Frontend

Next.js 16 + React 19 + Tailwind CSS 4 client statically exported (`output: "export"`) and served on the same origin by Spring Boot in production (`Dockerfile.vercel`).

## Routes

| Route | Description |
| --- | --- |
| `/login`, `/register` | Cookie-backed sign-in and registration |
| `/` | Dashboard summary and 7-day price drops |
| `/items` | Tracked Uniqlo SKUs (color + size) and instant refresh |
| `/items/detail?id=` | Price history chart, SKU health, and alert settings |
