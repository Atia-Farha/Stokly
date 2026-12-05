# Stokly — Frontend Prototype

> **Business operating system for small shops in Bangladesh:** point of sale, inventory, orders & delivery, customers, suppliers, expenses, staff attendance & payroll, SMS, social posts, and a hosted English/Bangla storefront with cash-on-delivery checkout.

This folder is the **frontend-only build**. It has no backend and makes no API calls. Every screen runs on realistic sample data for a fictional Dhaka grocery, **Shapla Mart**, stored as JSON in [`DemoData/`](./DemoData).

---

## Table of Contents

- [Quick Start](#quick-start)
- [Demo Data](#demo-data)
- [Code Layout](#code-layout)
- [Adding a Backend Later](#adding-a-backend-later)
- [Deploying on Vercel](#deploying-on-vercel)
- [Tech Stack](#tech-stack)

---

## Quick Start

**Requirements:** Node.js 20.9+ and pnpm (via Corepack)

```bash
corepack enable
pnpm install
pnpm dev          # http://localhost:3000
pnpm build && pnpm start
pnpm lint
```

**Access the demo:**
- Open the site → choose **Try the live demo** (no sign-in needed)
- Or sign in with any email/password (form is prefilled with demo owner account)
- Public storefront: `/store/demo` (Bangla: `/store/demo/bn`)

---

## Demo Data

| Feature | Implementation |
|---------|----------------|
| **Seed data** | `DemoData/*.json` — shaped exactly like API responses (`Product`, `Order`, `Employee`, `StorefrontPage`, etc.) |
| **Current dates** | All dates are relative to `DemoData/meta.json → anchorDate` and shifted forward on load |
| **Persistence** | Changes saved to `localStorage` (products, POS sales, storefront orders, website edits). Use **Reset demo data** (banner or user menu) to clear. |
| **AI features** | Template-based: website drafting, translation, social captions, voice commands use `DemoData/ai/` phrase books + shop data. TTS uses browser speech synthesis. |
| **Payments** | Simulated: subscription & SMS purchases confirm instantly; no gateway contacted. |

### DemoData Structure

```
DemoData/
├── meta.json                    # anchor date, demo login
├── account/                     # owner, team, permissions, invitations
├── settings/                    # organization profile, currencies
├── subscription/                # plans, current subscription, payment history
├── inventory/                   # products, categories, stock movements
├── sales/                       # orders (POS, storefront, manual), deliveries, invoices
├── customers.json
├── suppliers.json
├── expenses.json
├── hrm/                         # settings, departments, designations, employees,
                                 # compensations, holidays, attendance, payroll runs
├── sms/                         # balance, packages, logs, settings
├── storefront/                  # site, pages, revisions, media assets
└── ai/                          # website templates, social captions, voice intents
```

---

## Code Layout

| Path | Purpose |
|------|---------|
| `app/` | Next.js App Router pages (business app, auth, public storefront under `store/[slug]`) |
| `features/`, `components/` | Screens and UI components (shadcn/ui on Radix) |
| `lib/*-service.ts` | Data services with API-style contracts — same methods, params, and response types a backend would provide |
| `lib/data/` | Local data source: `store.ts` (loads `DemoData`, date alignment, persistence), `query.ts` (filtering, paging, errors), `session.ts` |
| `messages/` | English & Bangla UI strings (next-intl) |
| `public/demo/` | Product and storefront artwork |

---

## Adding a Backend Later

The UI talks to data only through `lib/*-service.ts`. To connect a real API:

1. Re-implement service method bodies with HTTP calls. **Keep method signatures and exported types.**
2. Store the access token from `authService.login` in `lib/data/session.ts` (already stores demo session ID).
3. Remove `lib/data/store.ts`, `lib/data/query.ts`, and `DemoData/` once no service imports them.

**No page or component needs to change.**

---

## Deploying on Vercel

| Setting | Value |
|---------|-------|
| **Root Directory** | `frontend` |
| **Framework Preset** | Next.js |
| **Build Command** | `pnpm build` |
| **Install Command** | `pnpm install` |
| **Environment Variables** | None required |
| **Note** | If Vercel's pnpm version doesn't match `packageManager` in `package.json`, add `ENABLE_EXPERIMENTAL_COREPACK=1` |

---

## Tech Stack

| Category | Technology |
|----------|------------|
| **Framework** | Next.js 16 (App Router, Turbopack), React 19, TypeScript |
| **Styling** | Tailwind CSS 4, shadcn/ui + Radix |
| **State & Data** | TanStack Query, localStorage persistence |
| **i18n** | next-intl (English + Bangla) |
| **Forms & Validation** | react-hook-form + zod |
| **Charts** | Recharts |
| **PDF Export** | jsPDF + autoTable |
| **Icons** | Lucide React |

---

*Part of the Stokly project for Aethermind 2026*