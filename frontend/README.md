# Stokly — frontend

Stokly is a business operating system for small shops in Bangladesh: point of sale, inventory, orders and delivery, customers, suppliers, expenses, staff attendance and payroll, SMS, social posts, and a hosted English/Bangla storefront with cash-on-delivery checkout.

This folder is the **frontend-only build**. It has no backend and makes no API calls. Every screen runs on realistic sample data for a fictional Dhaka grocery, **Shapla Mart**, stored as JSON in [`DemoData/`](./DemoData).

## Run it

Requires Node.js 20.9 or newer and pnpm (via Corepack).

```bash
corepack enable
pnpm install
pnpm dev          # http://localhost:3000
pnpm build && pnpm start
pnpm lint
```

Open the site and choose **Try the live demo**. You can also sign in with any email and password. The login form is prefilled with the demo owner account. The public storefront is at `/store/demo` (Bangla: `/store/demo/bn`).

## How the demo data works

- **`DemoData/*.json`** holds the seed data, shaped exactly like the API responses the UI expects (`Product`, `Order`, `Employee`, `StorefrontPage`, …).
- **Dates stay current.** Every date is written relative to `DemoData/meta.json → anchorDate` and moved forward to today when the app loads, so charts and "today" figures always look current.
- **Changes are kept in the browser.** New products, POS sales, storefront orders, website edits and so on are saved to `localStorage`. Use **Reset demo data** (banner or user menu) to start again.
- **"AI" features are template-based.** Website drafting, translation, social captions and voice commands use the phrase books and templates in `DemoData/ai/` together with the shop's own data. Spoken replies use the browser's speech synthesis.
- **Payments are simulated.** Subscription and SMS purchases are confirmed instantly; no payment gateway is contacted.

```
DemoData/
  meta.json                 anchor date and demo login
  account/                  owner, team, permissions, invitations
  settings/                 organization profile, currencies
  subscription/             plans, current subscription, payment history
  inventory/                products, categories, stock movements
  sales/                    orders (POS, storefront, manual), deliveries, invoices
  customers.json  suppliers.json  expenses.json
  hrm/                      settings, departments, designations, employees,
                            compensations, holidays, attendance, payroll runs
  sms/                      balance, packages, logs, settings
  storefront/               site, pages, revisions, media assets
  ai/                       website templates, social captions, voice intents
```

## Code layout

| Path                       | What it is                                                                                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/`                     | Next.js App Router pages (business app, auth, public storefront under `store/[slug]`)                                                                   |
| `features/`, `components/` | Screens and UI components (shadcn/ui on Radix)                                                                                                          |
| `lib/*-service.ts`         | The data services the UI calls. Each keeps an API-style contract: same methods, parameters and response types a backend would provide                   |
| `lib/data/`                | Local data source behind the services: `store.ts` (loads `DemoData`, date alignment, persistence), `query.ts` (filtering, paging, errors), `session.ts` |
| `messages/`                | English and Bangla UI strings (next-intl)                                                                                                               |
| `public/demo/`             | Product and storefront artwork                                                                                                                          |

## Adding a backend later

The UI talks to data only through `lib/*-service.ts`. To connect a real API:

1. Re-implement the bodies of the service methods with HTTP calls. Keep the method signatures and the exported types.
2. Store the access token returned by `authService.login` in `lib/data/session.ts`, which already stores the demo session id.
3. Remove `lib/data/store.ts`, `lib/data/query.ts` and `DemoData/` once no service imports them.

No page or component needs to change.

## Deploying on Vercel

- **Root Directory:** `frontend`
- **Framework preset:** Next.js (build `pnpm build`, install `pnpm install`)
- **Environment variables:** none required.
- If Vercel's pnpm version doesn't match `packageManager` in `package.json`, add `ENABLE_EXPERIMENTAL_COREPACK=1`.

## Tech stack

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript · Tailwind CSS 4 · shadcn/ui + Radix · TanStack Query · next-intl · Recharts · react-hook-form + zod
