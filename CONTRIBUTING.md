# Contributing to BillWise

Thank you for contributing to BillWise. Please follow these guidelines to keep the codebase clean, reliable, and well-tested.

## Development Workflow

1. Create a feature branch from `main` (or the active integration branch).
2. Copy `.env.example` to `.env` and never commit `.env` or real credentials.
3. Make focused, modular changes:
   - **Backend:** Keep route handlers thin in `backend/app/api/`; place business logic in `backend/app/services/` and financial math in `backend/app/core/billing_math.py` using `Decimal` and integer paise.
   - **Database:** Create Alembic migrations for any schema change (`alembic revision --autogenerate -m "..."`).
   - **Frontend:** Reuse the `--fw-*` Forest Green, Emerald & Mint tokens in `frontend/src/index.css` and `BillWiseLogo.jsx`.

## Verification Checklist Before Opening a PR

- Follow the [disposable database test workflow](README.md#testing). Running tests changes fixture accounts and subscriptions.
- Frontend production build and lint pass:
  ```bash
  cd frontend
  npm run lint
  npm run build
  ```
- No secrets, `.env` files, `node_modules/`, or `dist/` artifacts are staged.

## Commit Style

Use clear Conventional Commits:
- `feat(billing): ...`
- `fix(proration): ...`
- `docs(architecture): ...`
- `style(ui): ...`
- `chore(repo): ...`
