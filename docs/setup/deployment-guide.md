# Deployment guide

[BillWise](../../README.md) · [Local demo](../../README.md#isolated-demo) · [Runtime architecture](../architecture/system-architecture.md)

The [Vercel frontend](https://bill-wise-taupe-alpha.vercel.app/) and [Render API documentation](https://billwise-api-h8p6.onrender.com/docs) belong to the earlier deployment. Availability and deployed revisions have not been verified here. The stabilization branch awaits a separate deployment.

## Choose a deployment policy

Use `APP_ENV=production` on the hosted API. Do not deploy the local Compose override. The checked-in [Render blueprint](../../render.yaml) defines a Python web service in `backend`, PostgreSQL and Redis-compatible storage. Startup runs Alembic and Uvicorn without demo seeding. Review actual service bindings before any rollout.

| Setting | Shared portfolio demo | Normal application |
| --- | --- | --- |
| `DEMO_MODE` | `true` | `false` |
| `DATABASE_URL` | Dedicated fictional PostgreSQL database named `billwise_demo` | Dedicated application database |
| `REDIS_URL` | Dedicated private instance or namespace with no old jobs | Private broker and result backend shared by matching app processes |
| Authentication | Only the three configured portal identities can sign in | Seeded portal and fictional fixture identities are blocked |
| API access | Login, refresh and role-scoped reads. No CSV, writes, new registration, provider callbacks or scheduled work | Normal authorization and account lifecycle |
| `FAKE_GATEWAY_MODE` | `true` required | Keep `true` for isolated evaluation. Do not accept real customers or payments with simulated checkout. |
| `SMTP_HOST` | Leave blank. Delivery is suppressed. | Leave blank until private delivery is validated. |

Set a unique random `JWT_SECRET_KEY` of at least 32 characters per environment and review `SECRET_KEY`, the fallback. Never reuse local, CI or previous signing keys. Set `CORS_ORIGINS` to the exact frontend origin and `FRONTEND_URL` to its HTTPS base URL. Keep private values in service secrets. The API throttles selected auth requests in memory per process. Configure trusted proxy forwarding and edge rate and request-size limits before public traffic.

For a shared demo, override the blueprint's default database binding. Create a clean isolated database, migrate it, set distinct high-entropy `DEMO_CUSTOMER_PASSWORD`, `DEMO_STAFF_PASSWORD` and `DEMO_ADMIN_PASSWORD` values privately and run `python -m scripts.seed_demo_sanitized` once from `backend`. A blank value prevents access for that role. The configured value must also match the stored hash. Existing credentials are never reset by seeding. Never reuse a database containing real identities or private history. Keep elevated logins private. For normal operation, provision the initial administrator separately through a trusted operator process.

## Publication and historical cleanup

1. Before exposing any service, restrict access to older builds, inventory accounts created from legacy seeds and disable or rotate them under operator approval. Replace any reused database, signing or webhook credentials, invalidate prior sessions and review access logs. Removing credentials from the current revision leaves Git history intact.
2. Back up PostgreSQL and verify a restore in isolation. Quiesce old schedulers, workers and mail delivery. Review pending queues, result storage, logs and backups as potentially sensitive. Never replay retired auth messages. Do not purge shared broker data.
3. **Separate approval required** for each historical database. Count affected notification categories and outstanding unconsumed auth tokens without selecting raw values. Agree on a cutoff and expected counts. In a transaction mark pre-cutoff outstanding reset and verification rows consumed, and redact sensitive fields in affected notification details. Preserve financial and audit history. Roll back on any count mismatch. Verify residual counts and access controls before commit. Restrict retained backups and request fresh links after reopening access.
4. No new schema revision is required for this change. Run `alembic upgrade head` on the intended database and verify `b4c5d6e7f8a9`. Never infer past prices from today's catalog or reseed an existing demonstration to repair a refund.

## Frontend and smoke checks

Use [Vercel](https://vercel.com) with root `frontend`, build command `npm run build`, output `dist`, `VITE_API_URL` set to the API origin plus `/api` and `VITE_ENABLE_DEMO_LOGIN=false`. Keep all passwords server-side. Release the matching API and frontend together because the trend field and recovery link format changed.

Check `/health` and both dependency fields of `/health/ready`. The enhanced production build disables `/docs`, `/redoc` and `/openapi.json`. The historical hosted documentation link above describes the older version. Test all three role boundaries, direct SPA routes, invoice downloads, and rejection of writes and CSV exports in a shared demo. Run settlement and recovery checks only in isolated interactive environments.

## Scheduled work and external integrations

The blueprint has no Celery Worker or Beat. A normal scheduled deployment needs a continuously available worker and a single scheduler with the same database, Redis, environment and mode as the API. See [Compose](../../docker-compose.yml) and the [schedule](../architecture/system-architecture.md#scheduled-processing). Old queue names and Beat files are intentionally not reused. Reconcile pending work before cutover.

Account links use direct SMTP after commit. General billing emails need the worker. Before external email, validate `SMTP_HOST`, `SMTP_PORT`, `SMTP_USE_TLS`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`, sender authorization and HTTPS links in a separate environment. Before real payments, validate merchant keys, the webhook secret, signed callbacks, retries, settlement and provider-side refunds in a sandbox. Local refund accounting does not transfer funds.

## Rollback

Freeze writes and scheduling. Revert the frontend, API and workers together to a reviewed compatible revision and verify the database head and queue namespace before resuming jobs. Keep old credential paths and token-bearing responses inaccessible. If no safe prior release exists, keep access restricted. Restore a verified backup into a separate database only with approval and reconcile intervening payments before cutover.
