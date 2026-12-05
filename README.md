# Stokly

**The All-in-One Operating System for Bangladeshi SMEs**

*Stokly unifies POS, inventory, online storefront, voice AI, payroll, courier shipping, and local payments—so small businesses can stop juggling tools and start growing.*

https://github.com/user-attachments/assets/c9866432-aa6e-440a-99b3-bd2ba30cc211

---

## Table of Contents

- [1. Introduction](#1-introduction)
  - [The Problem: Operational Chaos for Bangladeshi SMEs](#the-problem-operational-chaos-for-bangladeshi-smes)
  - [The Solution: One Platform, Three Portals](#the-solution-one-platform-three-portals)
- [2. How It Works & Tech](#2-how-it-works--tech)
  - [End-to-End Flow](#end-to-end-flow)
  - [Planned System Architecture](#planned-system-architecture)
  - [Planned Tech Stack](#planned-tech-stack)
  - [Run Locally](#run-locally)
- [3. UN Goal (SDG) Alignment](#3-un-goal-sdg-alignment)
  - [Primary: SDG 8 — Target 8.3](#primary-sdg-8--target-83)
  - [Supporting: SDG 9 — Target 9.3](#supporting-sdg-9--target-93)
  - [Supporting: SDG 12 — Target 12.5](#supporting-sdg-12--target-125)
  - [Measurable Impact Indicators](#measurable-impact-indicators-tracked-in-stokly)
- [4. Future Plan](#4-future-plan)
  - [Business Model: B2B SaaS + Usage-Based Add-ons](#business-model-b2b-saas--usage-based-add-ons-validated-from-frontend)
  - [Go-To-Market Strategy](#go-to-market-strategy)
- [5. Key Features](#5-key-features)
  - [Operations Workspace](#operations-workspace)
  - [Public Storefront](#public-storefront)
  - [Control Admin Portal](#control-admin-portal)
- [7. AI Tools Used](#7-ai-tools-used)
- [8. Conclusion](#8-conclusion)

## 1. Introduction

### The Problem: Operational Chaos for Bangladeshi SMEs

Small and medium enterprises in Bangladesh—whether running a physical shop, selling on Facebook (F-commerce), or both—are stuck with fragmented, manual workflows:

- **Paper notebooks** for daily sales
- **Spreadsheets** for inventory that never match reality
- **Phone calls** to book couriers (Steadfast, Pathao, Paperfly)
- **Separate apps** for bKash, bank transfers, and SSLCommerz payments
- **Ad-hoc tracking** for staff attendance and payroll

This fragmentation causes **lost revenue** (selling out-of-stock items), **high operational friction** (manually copying addresses, sending reminders), and **language/tech barriers** (English-only software, USD pricing, no local payment gateways, complex forms instead of voice commands).

### The Solution: One Platform, Three Portals

**Stokly** is a single all-in-one operating system built specifically for Bangladeshi businesses:

| Portal | For | What It Does |
|--------|-----|--------------|
| **Operations Workspace** | Business Owners & Staff | POS, inventory, orders, voice AI (Bangla/English), website builder, courier dispatch, SMS, expenses, HRM & payroll |
| **Public Storefront** | End Customers | Bilingual (En/Bn) mobile shop, BDT pricing, COD & pickup, guest checkout, order tracking |
| **Control Admin Portal** | Platform Operators | Multi-tenant monitoring, subscriptions, payments, refunds, SMS pricing, gateway health |

---

## 2. How It Works & Tech

### End-to-End Flow

1. **Multi-Tenant Isolation** — Every business gets its own private workspace (`Organization`). One shop's data never touches another's.
2. **Unified Inventory & Order Engine** — POS sales, manual entries, and online orders all flow into one system. Stock auto-deducts on confirmation, restores on cancellation/return.
3. **Bilingual & Local-First** — Switch between **English** and **Bangla (বাংলা)** instantly. Timezone locked to `Asia/Dhaka`, currency defaults to **BDT (৳)**.
4. **AI Co-Pilot** —
   - **Voice AI**: Speak naturally in Bangla or English to add products, build invoices, or ask *"What were my sales today?"* — uses browser mic + OpenAI with local keyword fallback.
   - **AI Website Builder & Social Studio**: Generates storefront pages, product descriptions, En↔Bn translations, quality checks, and ready-to-post social captions + promotional images.

### Planned System Architecture

Stokly is built as a **three-app web architecture** backed by a single relational database and external Bangladeshi & AI service providers:

```mermaid
flowchart TD
    Owner["Business Owner & Staff"] --> FE["Owner Workspace & Storefront (Next.js)"]
    Customer["Online Shopper"] --> FE
    SuperAdmin["Platform Operator"] --> Admin["Stokly Control Portal (Next.js)"]

    FE -->|"API Requests"| BE["Core Backend API (NestJS)"]
    Admin -->|"Admin API Requests"| BE

    BE --> DB[("PostgreSQL Database")]
    BE --> Storage["Local Asset Storage (Storefront Images)"]

    BE -->|"Voice, CMS & Social AI"| OpenAI["OpenAI APIs"]
    BE -->|"Subscriptions & SMS Credits"| Pay["bKash & SSLCommerz"]
    BE -->|"Parcel Booking & Tracking"| Courier["Steadfast, Pathao & Paperfly"]
    BE -->|"Customer Notifications"| SMS["BulkSMS BD"]
    BE -->|"Verification & Invites"| Email["SMTP Email"]
```

### Planned Tech Stack

| Layer | Technology |
|-------|------------|
| **Frontend** | Next.js, React, TypeScript, Tailwind CSS |
| **Backend** | NestJS, TypeScript, TypeORM |
| **Database** | PostgreSQL |
| **AI** | OpenAI APIs & Web Speech API |
| **Payments** | bKash & SSLCommerz |
| **Couriers & Messaging** | Steadfast, Pathao, Paperfly, BulkSMS BD & SMTP Email |
| **Deployment** | Docker |

### Run Locally

Currently, this repository contains only the frontend prototype code. To run the frontend prototype locally, see [`/frontend/README.md`](/frontend/README.md)

---

## 3. UN Goal (SDG) Alignment

Stokly directly advances three UN Sustainable Development Goals:

### Primary: **SDG 8 — Target 8.3**
> *"Promote development-oriented policies that support productive activities, decent job creation, entrepreneurship, creativity and innovation, and encourage the formalization and growth of micro-, small- and medium-sized enterprises, including through access to financial services."*

**How Stokly delivers:**
- **Formalizes informal businesses** — Replaces notebooks with digital accounting, tax/profit tracking, itemized invoices, and expense logs (credit-ready, audit-ready)
- **Decent work & transparent payroll** — HRM module tracks attendance, grace periods, paid holidays, and salary calculations with auditable pay slips
- **Lowers entrepreneurship barriers** — Bangla voice-driven POS/inventory and zero-code AI website builder let non-technical founders run professional omnichannel businesses

### Supporting: **SDG 9 — Target 9.3**
Connects SMEs to digital payment rails (bKash, SSLCommerz) and national logistics networks (Steadfast, Pathao, Paperfly).

### Supporting: **SDG 12 — Target 12.5**
Reduces paper waste via digital PDFs/SMS, and cuts dead-stock/spoilage through real-time low-stock alerts.

### Measurable Impact Indicators (Tracked in Stokly)
| Indicator | What It Measures |
|-----------|------------------|
| **MSMEs Formalized** | Active orgs using digital POS, invoicing, expense tracking |
| **Jobs & Fair Payroll** | Employees onboarded in HRM with verified attendance & finalized payroll |
| **Digital Commerce Volume** | Total GMV through storefronts, bKash, SSLCommerz |
| **Operational Time Saved** | Reduction in manual order/parcel entry via automated courier booking & Bangla Voice AI |

---

## 4. Future Plan

### Business Model: B2B SaaS + Usage-Based Add-ons (Validated from Frontend)

| Tier | Price | Duration | Limits | Best For |
|------|-------|----------|--------|----------|
| **Trial** | ৳0 (Free) | 14 days | 2 users, 100 items | Frictionless onboarding |
| **Basic** | ৳990/mo | 30 days | 3 users, 1,000 items | Single-counter shops |
| **Premium** | ৳2,490/mo | 30 days | 10 users, 10,000 items | In-store + online sellers (most popular) |
| **Enterprise** | ৳5,990/mo | 30 days | Unlimited users & items | Multi-branch, high-volume |

**Pay-As-You-Go SMS Credits:** ৳0.50/SMS (min. 100 SMS / ৳50) — recurring high-margin micro-transaction stream.

### Go-To-Market Strategy

| Phase | Focus | Tactics |
|-------|-------|---------|
| **1. Beachhead** (Dhaka & major cities) | F-commerce & single-branch retail | **14-day free trial** + instant subdomain (`shopname.stokly.com`), Bangla Voice AI, zero-fee COD storefront |
| **2. Ecosystem Partnerships** | Courier & payment provider bases | Co-market with Steadfast, Pathao, Paperfly, bKash, SSLCommerz for pre-integrated onboarding |
| **3. Nationwide Scale** | Feature expansion & enterprise | RedX courier API, loyalty points engine, auto expiry reminders, OTP verification, multi-branch transfers, white-label domains |

---

## 5. Key Features

### Operations Workspace
- **POS**: Product search (name/barcode/SKU), cart with quantity, customer attach, discounts, multiple payment methods (cash, card, mobile banking, COD, delivery partner), delivery options (pickup/delivery with courier selection), voice command integration, invoice generation, auto stock deduction
- **Inventory**: Products with Bangla names, SKU, barcode (EAN-13 generation), category, price/cost, stock tracking (low/out-of-stock alerts), stock movements log, categories management
- **Orders**: Unified queue for POS/manual/storefront orders, status workflow (pending→confirmed→processing→shipped→delivered/cancelled/returned), payment status tracking, auto customer totals
- **Voice AI**: 3 modes—inventory (add product), POS (build invoice), assistant (query sales/stock/expenses/orders). Bangla & English speech recognition + TTS
- **Website Builder**: Drag-and-drop sections (hero, product grid, category nav, banner, image-text, contact), AI outline/draft/translate/review, undo/redo, revisions, responsive preview
- **Couriers**: Steadfast (COD, home/hub delivery), Pathao (city/zone/area pickers for Dhaka/Chattogram/Gazipur/Narayanganj), Paperfly (tracking sync)
- **HRM & Payroll**: Employees (departments/designations), attendance (clock in/out, leave, holidays), compensation (monthly/daily), payroll runs (draft→finalize→paid), CSV export
- **SMS**: BulkSMS BD, ৳0.50/SMS, balance tracking, usage stats, phone validation (BD format)
- **Payments**: bKash (phone), SSLCommerz (email/phone, cards/mobile banking/internet banking)
- **Multi-tenant**: Organization-scoped data, team invitations with roles, email verification

### Public Storefront
- Subdomain-based (`shopname.stokly.com`)
- Bilingual (English/Bangla) with locale switching
- Guest checkout: COD delivery or store pickup
- Cart with live stock validation
- Order tracking by order number + phone
- Products published from same catalog as POS

### Control Admin Portal
- Platform-wide organization monitoring
- Subscription plan management
- Payment/refund tracking
- SMS pricing configuration
- Gateway health monitoring

---

## 7. AI Tools Used

| Task | AI Tool |
|------|---------|
| Main development & architecture | **Claude Code** |
| Refactoring & code improvements | **Nemotron 3 Ultra** |
| Pitch Deck creation | **Claude** |
| Pitch Video's script & voice | **Vidsembly** |

---

## 8. Conclusion

**Stokly is a production-structured, multi-tenant platform purpose-built for Bangladesh.**

By unifying **in-store POS, online storefronts, Bangla/English Voice AI, AI marketing/CMS tools, HRM & payroll, local couriers, and bKash/SSLCommerz payments** under one roof, Stokly solves the everyday operational chaos holding back local SMEs—empowering them to **formalize, scale, and compete in the digital economy**.

---

Built for _**Aethermind 2026**_ by Team _**UIU_Standalone_Kernel**_
