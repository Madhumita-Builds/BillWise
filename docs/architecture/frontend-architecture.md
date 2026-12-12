# Frontend Architecture

The BillWise frontend is a **React 19** single-page application bundled with **Vite 8** and styled with **Tailwind CSS v4** and a custom **Forest Green, Emerald & Mint** design system.

## Directory Layout (`frontend/src/`)

```text
frontend/src/
├── api/
│   └── client.js                 # Axios instance (/api), Bearer interceptor, refresh rotation
├── components/
│   ├── BillWiseLogo.jsx          # Reusable SVG logo + wordmark (dark/light variants)
│   ├── ChangePlanModal.jsx       # Dynamic /catalog/plans subscription & plan-switch modal
│   ├── DashboardShell.jsx        # Fixed 260px Forest sidebar, mobile drawer, header card
│   ├── Navbar.jsx                # Top navigation with frosted-glass pill links
│   └── SimulatePaymentModal.jsx  # Test-mode payment success/failure simulator modal
├── context/
│   └── AuthContext.jsx           # JWT decode, login, register, logout, localStorage sync
├── pages/
│   ├── AdminDashboard.jsx        # Admin KPIs, Chart.js analytics, catalog, staff, ledger
│   ├── CustomerDashboard.jsx     # 5-tab Customer portal (Home, Billing, Cloud, History, Profile)
│   ├── LandingPage.jsx           # 9-section marketing & product showcase with 3D coins & FAQ
│   ├── Login.jsx                 # Split-screen Forest login + quick demo role buttons
│   ├── PricingPage.jsx           # Live /catalog/plans view with monthly/yearly filter
│   ├── Register.jsx              # Customer registration form
│   └── StaffDashboard.jsx        # Staff customer, subscription, invoice, payment & refund desk
├── App.jsx                       # BrowserRouter & role-guarded ProtectedRoute wrapper
├── index.css                     # Design tokens (--fw-*), 3D card styles, animations
└── main.jsx                      # React root mount
```

## Routing & Role Protection (`App.jsx`)

| Route | Component | Allowed Roles |
|---|---|---|
| `/` | `LandingPage` | Public |
| `/pricing` | `PricingPage` | Public |
| `/login` | `Login` | Public |
| `/register` | `Register` | Public |
| `/dashboard` | `CustomerDashboard` | `customer`, `admin`, `staff` |
| `/staff` | `StaffDashboard` | `staff`, `admin` |
| `/admin` | `AdminDashboard` | `admin` |

`ProtectedRoute` redirects unauthenticated visitors to `/login` and redirects authenticated users without permission to their role's home route.

## API Client & Auth Flow (`src/api/client.js` & `AuthContext.jsx`)

- All requests use `baseURL: '/api'` (proxied by Nginx in Docker or Vite dev proxy).
- Request interceptor injects `Authorization: Bearer <access_token>` from `localStorage`.
- Response interceptor catches HTTP `401`, exchanges `refresh_token` via `POST /api/auth/refresh`, retries the original request, or clears tokens and redirects to `/login` on failure.

## Visual Design System

- **Palette:** Forest Green (`#071A13`, `#0D281C`, `#123B2A`, `#153D2B`), Emerald (`#35B875`), Mint (`#9BE7B5`, `#B9E7C8`), Off-White (`#F3F5EC`).
- **Typography:** `Plus Jakarta Sans` (UI/headings), `Caveat` (selective handwritten accent headings), `JetBrains Mono` (`.font-mono-num` tabular financial figures).
- **3D Surface & Motion:** Staggered `fw-card-pop` 3D card entrance, interactive 3D hover elevation, falling 3D metallic coins on the landing hero, and `@media (prefers-reduced-motion: reduce)` fallbacks.
