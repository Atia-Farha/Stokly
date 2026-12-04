# Stokly — Non-Technical Documentation


## 1. Introduction

### Identity
- **Product Name:** Stokly
- **Category:**  Daily Goods (FMCG) and Retail
- **Target Market:** Small and Medium Enterprises (SMEs), retail shops, and social-commerce (F-commerce) sellers in **Bangladesh**.

### The Main Problem
Small and growing businesses in Bangladesh—whether running a physical shop, selling on Facebook, or both—typically rely on disconnected tools: paper notebooks for daily sales, spreadsheets for stock, manual phone calls for courier bookings, separate apps for bKash/bank payments, and ad-hoc tracking for staff attendance and salaries. This fragmentation causes:
1. **Lost Revenue & Stock Errors:** Selling items that are already out of stock, or losing track of true profit margins across in-store and online sales.
2. **High Operational Friction:** Manually copying customer addresses into courier portals (Steadfast, Pathao, Paperfly), sending payment reminders, and creating social media posts.
3. **Language & Tech Barriers:** Most global business software is English-only, priced in USD, lacks local payment gateways (bKash, SSLCommerz), and requires typing complex forms instead of natural voice commands.

### How Users Will Use Stokly
Stokly acts as a **single all-in-one operating system** for a business, with three distinct portals:

1. **For Business Owners & Staff (The Operations Workspace):**
   - **Sign up & Onboard:** An owner registers a business, automatically receives a **7-day free trial**, and can invite staff members with custom module-by-module permissions (e.g., cashier can use POS, manager can edit inventory, only owner can run payroll).
   - **Sell In-Store (POS) & Online:** Process walk-in sales at the counter (with barcode scanning, discounts, and receipts) or manage incoming online orders from one unified queue.
   - **Use Voice AI (English & Bangla):** Speak naturally in **Bangla or English** to add new products to inventory, build a POS invoice hands-free, or ask the AI assistant questions like *"What were my sales today?"* or *"Which items are low on stock?"*
   - **Launch an Online Storefront in Minutes:** Use the built-in drag-and-drop **Website Builder** (with AI copywriting and English-to-Bangla translation) to publish a bilingual storefront at `yourshop.yourdomain.com`.
   - **Ship, Notify & Manage Staff:** Dispatch parcels directly to **Steadfast** or **Pathao**, track **Paperfly** deliveries, send automated/bulk **SMS** alerts to customers, track **expenses**, and manage **employee attendance & monthly payroll**.

2. **For End Customers (The Public Storefront):**
   - Browse a fast, mobile-friendly online shop in **English or Bangla** with prices in **Bangladeshi Taka (`৳` / BDT)**.
   - Add items to a cart (with live stock checks), place **Cash on Delivery (COD)** or pickup orders without needing to create an account, and track order status using their order number and phone number.

3. **For Platform Operators (Stokly Control Admin Portal):**
   - Monitor all registered businesses, manage subscription plans, view platform-wide bKash/SSLCommerz payments and issue refunds, and configure global SMS pricing and gateway health.


## 2. How It Works & Tech

### How the Product Works (End-to-End Flow)
1. **Multi-Tenant Isolation:** Every business that signs up gets its own isolated workspace (`Organization`) sharing the same platform, ensuring one shop's products, customers, staff, and orders are completely private from another's.
2. **Unified Inventory & Order Engine:** Whether a sale happens at the physical **POS counter**, is entered **manually**, or comes from the **public online storefront**, all orders flow into a single system that automatically deducts stock when confirmed and restores stock if cancelled or returned.
3. **Bilingual & Local-First Experience:** Users can switch the interface between **English** and **Bangla (`বাংলা`)** at any time, with timezone locked to `Asia/Dhaka` and currency defaulting to **BDT (`৳`)**.
4. **AI Co-Pilot:**
   - **Voice AI:** Uses the browser's microphone to transcribe speech, sends it to OpenAI to understand intent (with a built-in local keyword fallback if offline/unconfigured), executes the action, and can read answers aloud in Bangla or English using AI text-to-speech.
   - **AI Website Builder & Social Content Studio:** Generates storefront page outlines, product descriptions, English↔Bangla translations, pre-publish quality checks, and ready-to-post social media captions and promotional images.

### System Architecture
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

### Tech Stack
- **Frontend:** Next.js, React, TypeScript, Tailwind CSS
- **Backend:** NestJS, TypeScript, TypeORM
- **Database:** PostgreSQL
- **AI:** OpenAI APIs & Web Speech API
- **Payments:** bKash & SSLCommerz
- **Couriers & Messaging:** Steadfast, Pathao, Paperfly, BulkSMS BD & SMTP Email
- **Deployment:** Docker


## 3. UN Goal (SDG)

Stokly directly supports **UN Sustainable Development Goal 8 (Decent Work and Economic Growth)**, **Goal 9 (Industry, Innovation, and Infrastructure)**, and **Goal 12 (Responsible Consumption and Production)**:

### Primary Target: **UN SDG 8 — Target 8.3**
> *"Promote development-oriented policies that support productive activities, decent job creation, entrepreneurship, creativity and innovation, and encourage the formalization and growth of micro-, small- and medium-sized enterprises, including through access to financial services."*

- **How Stokly Helps Reach Target 8.3:**
  - **Formalizing Informal Businesses:** Replaces notebooks and scattered chats with structured digital accounting, tax/profit tracking, itemized invoices, and expense logs—making MSMEs credit-ready and audit-ready.
  - **Decent Work & Transparent Payroll:** The built-in **HRM & Payroll** module tracks staff attendance, grace periods, paid holidays, and monthly/daily salary calculations with auditable pay slips, protecting both employers and workers.
  - **Lowering the Barrier to Entrepreneurship:** Voice-driven inventory/POS in Bangla and a zero-code AI Website Builder allow non-technical shopkeepers and solo founders to run a professional omnichannel business.

### Supporting Targets
- **SDG 9 — Target 9.3** *(Increase the access of small-scale industrial and other enterprises to financial services and their integration into value chains and markets)*: Connects local SMEs directly to digital payment rails (**bKash**, **SSLCommerz**) and national logistics networks (**Steadfast**, **Pathao**, **Paperfly**).
- **SDG 12 — Target 12.5** *(Substantially reduce waste generation)*: Cuts paper receipt/invoice waste via digital PDFs and SMS notifications, and reduces dead-stock/spoilage through real-time low-stock and out-of-stock alerts.

### Measurable Impact Indicators (Trackable Directly in Stokly)
1. **MSMEs Formalized:** Number of active organizations using digital POS, invoicing, and expense tracking.
2. **Jobs & Fair Payroll Tracked:** Number of employees onboarded in HRM with verified digital attendance and finalized monthly payroll runs.
3. **Digital Commerce Volume:** Total Gross Merchandise Value (GMV) processed through online storefronts, bKash, and SSLCommerz.
4. **Operational Time Saved:** Reduction in manual order/parcel entry time via automated courier booking and Bangla Voice AI commands.


## 4. Future Plan

### Business Model
Stokly operates on a **B2B SaaS Subscription + Usage-Based Add-on** model:

1. **Tiered Monthly Subscriptions:**
   - **Trial:** **Free** for 7 days (up to 5 users, 100 inventory items) — frictionless onboarding.
   - **Basic:** **29 / month** (30 days, up to 10 users, unlimited inventory).
   - **Premium *(Most Popular)*:** **99 / month** (30 days, up to 50 users, unlimited inventory).
   - **Enterprise:** **299 / month** (30 days, unlimited users, unlimited inventory).
   > [!IMPORTANT]
   > **Audit Finding on Pricing Currency:** In the database schema, default seeded plan prices are stored as `29`, `99`, and `299` with a default `currency` column of `'USD'`, whereas the bKash/SSLCommerz checkout flow forces `currency: 'BDT'`. Before commercial launch, the team should standardize plan amounts in BDT (e.g., ৳999 / ৳2,499 / ৳4,999 or USD-equivalent conversion) so display and payment amounts match cleanly.

2. **Pay-As-You-Go SMS Credits:**
   - Businesses prepay for SMS bundles at **৳0.50 per SMS** (minimum purchase: **100 SMS / ৳50**) via bKash or SSLCommerz, creating a recurring, high-margin micro-transaction stream.

### Go-To-Market & Growth Strategy
1. **Phase 1 — Beachhead (Dhaka & Major Cities F-Commerce & Retail):**
   - Target Facebook-page sellers and single-branch retail shops (clothing, electronics, cosmetics, groceries) using the **7-day free trial** and instant **subdomain storefront** (e.g. `shopname.stokly.com`) as the primary hook.
   - Leverage Bangla Voice AI and zero-fee Cash-on-Delivery storefront setup to convert non-technical merchants.
2. **Phase 2 — Ecosystem Partnerships:**
   - Co-market with courier partners (Steadfast, Pathao, Paperfly) and payment providers (bKash, SSLCommerz) to offer pre-integrated onboarding for their merchant bases.
3. **Phase 3 — Nationwide Scale & Feature Expansion:**
   - Complete the remaining roadmap integrations (e.g., **RedX** courier API, live **Customer Loyalty** points engine, automated **subscription expiry email reminders**, and **OTP verification**).
   - Introduce multi-branch inventory transfers and white-label custom domains for Enterprise merchants.


## 5. Conclusion

Stokly is not a static wireframe—it is a **full-stack, production-structured multi-tenant platform** purpose-built for Bangladeshi businesses. By uniting in-store POS, online storefronts, Bangla/English Voice AI, AI marketing/CMS tools, HRM & payroll, local couriers, and bKash/SSLCommerz payments under one roof, Stokly solves the everyday operational chaos holding back local SMEs—empowering them to formalize, scale, and compete in the digital economy.
