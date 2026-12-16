# Deployment guide

[BillWise](../../README.md) · [Local demo](../../README.md#isolated-demo) · [Runtime architecture](../architecture/system-architecture.md)

The [Vercel frontend](https://bill-wise-taupe-alpha.vercel.app/) and [Render API documentation](https://billwise-api-h8p6.onrender.com/docs) belong to the earlier deployment. Availability and deployed revisions have not been verified here. The stabilization branch awaits a separate deployment.

## Before exposing a demo

- Keep the current build private until account recovery data is protected. [Authentication](../../backend/app/api/auth.py) passes raw recovery and verification tokens into [notification details](../../backend/app/services/notification_service.py). The [admin notification endpoint](../../backend/app/api/admin.py) returns those details. Remove sensitive payloads from persistent history and API output, review existing data and test access restrictions before release.
- Review seeded privileged users and the [sign-in shortcuts](../../frontend/src/pages/Login.jsx). Set `VITE_ENABLE_DEMO_LOGIN=false` when building a public frontend. Hiding buttons alone leaves any seeded accounts in place. Restrict privileged access separately.
- Use dedicated data stores and fictional identities. Keep payments simulated, review webhook signing configuration and prevent external email delivery. The local demo override is development configuration. The Render blueprint does not enable `DEMO_MODE` by itself.

## Hosting configuration

1. Review [render.yaml](../../render.yaml) against the intended environment. It defines a PostgreSQL database, a Redis-compatible key-value service and a Python web service rooted at `backend`. Startup migrates, runs the standard seed and starts Uvicorn. Review or replace that seed step before using real data.
2. Provide the database and Redis settings through service bindings. Check `APP_ENV=production`, independent strong signing secrets, `FAKE_GATEWAY_MODE=true` and the exact frontend origin in `CORS_ORIGINS`. Keep secrets out of source control and frontend variables.
3. For a fictional demo, explicitly enable `DEMO_MODE=true`, leave external SMTP disabled and confirm the isolated database target before any seeding. The [sanitized seed](../../backend/scripts/seed_demo_sanitized.py) includes the base seed. It cannot anonymize an existing database.
4. Configure [Vercel](https://vercel.com) with root `frontend`, build command `npm run build` and output `dist`. Set `VITE_API_URL` to the chosen API origin followed by `/api`. Verify direct navigation to portal routes as well as in-app navigation.
5. Check `/health`, the database and Redis fields of `/health/ready`, and `/docs` on the API origin. Test authorization, PDF downloads and simulated payments with disposable accounts.

## Background jobs and delivery

The checked-in [Render](https://render.com) blueprint omits both Celery processes. Redis alone cannot run scans or deliver queued mail. For scheduled processing, provide a continuously running worker and a single Beat scheduler using the same backend revision, database and queue. See the [Compose commands](../../docker-compose.yml) and [schedule](../architecture/system-architecture.md#scheduled-processing).

Verify task execution and email capture separately. Mailpit is local. External delivery requires reviewed SMTP settings and a running worker. No live payment or end-to-end Razorpay sandbox verification is implied.
