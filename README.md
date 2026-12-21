# Invotize — Calm B2B Invoicing, DP Milestones & Client Payment Intelligence

![Next.js 15](https://img.shields.io/badge/Next.js-15_App_Router-111214?style=flat-square&logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-111214?style=flat-square&logo=typescript)
![Prisma](https://img.shields.io/badge/Prisma_ORM-SQLite_%7C_PostgreSQL-111214?style=flat-square&logo=prisma)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-111214?style=flat-square&logo=tailwindcss)
![License: MIT](https://img.shields.io/badge/License-MIT-4f775d?style=flat-square)

**Invotize** is a fullstack B2B invoicing and revenue management web application tailored for agencies, software studios, contractors, and consultants billing in **Indonesian Rupiah (`Rp` / IDR)**.

It unifies the full **Quote → Down Payment (DP) Invoice → Cash Collection** workflow with a serene monochrome & obsidian visual design, native installment milestone tracking, and automated **Client Payment Speed Intelligence (`0–100`, Grade `A–D`)**.

Read the complete product specification, scoring formulas, and business rules in **[docs/PRD.md](docs/PRD.md)**.

![Invotize Overview Dashboard](docs/screenshots/01-overview.png)

---

## Highlights & Key Features

| Module | What It Does |
| :--- | :--- |
| **Overview (`/`)** | Morning overdue pulse, interactive **`Collected vs Invoiced`** dual-line SVG chart (`3 Months` / `12 Months`), Obsidian **`Invoices Health`** radial arc dial gauge, and 4 KPI micro-chart cards. |
| **Estimates (`/estimates`)** | 4-column **Drag-and-Drop Kanban Board** (`Draft → Waiting on Client → Accepted → Declined`) + responsive **`List`** table, live KPI recalculation (`In Pipeline`, `Ready to Invoice`, `Expiring This Week`, `Win Rate`), persistent **`Undo`** toast, full Create/Edit/Delete CRUD, and 1-click **`Convert to Invoice`** with duplicate-conversion lock. |
| **DP & Installment Milestones (`/invoices`)** | Choose **`Full Payment (100%)`** or **`DP / Installments`** (`30/70`, `50/50`, `30/40/30`, or custom 2–4 splits) with guaranteed zero-drift Rupiah rounding, fine ruler progress bar, horizontal lifecycle timeline (`Created → Sent → Viewed → DP Paid → Settled`), atomic **`+ Record Payment`** transactions, **`Copy Reminder`** (WhatsApp/Email ready), CSV export, and clean **`Print / Save as PDF`** invoice view. |
| **Clients & Payment Speed Intelligence (`/clients`)** | Server-computed **Payment Speed Score (`0–100`)**, **Grade (`A`–`D` / `NEW`)**, 5-dot speed rating, settlement-day sparkline, and **Smart DP Recommendation** automatically surfaced when converting estimates or issuing invoices (e.g., Grade C slow payers trigger a 50% DP recommendation). |
| **Workspace UX & Security** | Real Email/Password auth (`bcryptjs` + HTTP-only HS256 JWT + Edge Web Crypto middleware), **1-Click Demo Workspace**, global **`Ctrl + K` Quick Search** across invoices/estimates/clients, and **Workspace Settings** (editable company & bank settlement details). |

---

## Architecture & Database Schema

```mermaid
erDiagram
    User ||--o{ Client : owns
    User ||--o{ Estimate : owns
    User ||--o{ Invoice : owns
    Client ||--o{ Estimate : receives
    Client ||--o{ Invoice : receives
    Estimate ||--|{ EstimateItem : contains
    Estimate |o--o| Invoice : converts_to
    Invoice ||--|{ InvoiceItem : contains
    Invoice ||--o{ PaymentMilestone : schedules
    Invoice ||--o{ PaymentRecord : logs
    Invoice ||--o{ InvoiceEvent : tracks
    PaymentMilestone |o--o{ PaymentRecord : settled_by
```

### API Surface

| Endpoint | Methods | Purpose |
| :--- | :--- | :--- |
| `/api/auth/register`, `/login`, `/demo`, `/logout`, `/me` | `GET`, `POST`, `PATCH` | Session auth, 1-click demo seeding, & workspace profile/bank settings |
| `/api/dashboard?range=3m\|12m` | `GET` | Aggregated time-series, `Invoices Health` score, overdue pulse, & KPIs |
| `/api/estimates` & `/api/estimates/[id]` | `GET`, `POST`, `PATCH`, `DELETE` | Estimates CRUD + live pipeline KPIs |
| `/api/estimates/[id]/status` & `/convert` | `PATCH`, `POST` | Kanban persistence with conversion lock (`409`) & atomic DP Invoice creation |
| `/api/invoices` & `/api/invoices/[id]` | `GET`, `POST`, `PATCH`, `DELETE` | Invoices CRUD, `MARK_SENT` / `MARK_VIEWED` transitions, & overdue resolution |
| `/api/invoices/[id]/payments` | `POST` | Atomic Prisma `$transaction` recording DP/milestone or partial payments |
| `/api/clients` & `/api/clients/[id]` | `GET`, `POST`, `PATCH`, `DELETE` | Client CRUD + dynamic Payment Speed Score & Smart DP Recommendation engine |

---

## Quick Start (Local Development)

**Prerequisites:** Node.js `>= 20` and npm `>= 10`.

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env

# 3. Create SQLite database & seed 12 months of realistic IDR B2B data
npm run db:push
npm run db:seed

# 4. Verify financial & scoring logic checks
npm run test:finance

# 5. Run the development server
npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)** and click **Try 1-Click Demo Workspace** (or sign in manually):
- **Demo Email:** `noor@invotize.id`
- **Demo Password:** `demo1234`

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Generate Prisma client & run production build |
| `npm run start` | Serve production build on `http://localhost:3000` |
| `npm run lint` | Run ESLint (`next/core-web-vitals` + `next/typescript`) |
| `npm run test:finance` | Run unit assertions for IDR formatting, PPN 11%, DP rounding, & Speed Score |
| `npm run db:push` | Sync Prisma schema to SQLite |
| `npm run db:seed` | Reset and re-seed demo workspace (`8` clients, `20` invoices, `10` estimates) |

---

## Migrating to PostgreSQL (Supabase / Neon)

The Prisma schema is portable across relational engines:
1. Update `provider = "postgresql"` in [prisma/schema.prisma](prisma/schema.prisma).
2. Set `DATABASE_URL` and a strong `JWT_SECRET` in your hosting environment variables.
3. Run `npx prisma db push && npm run db:seed`.

---

## Screenshots

### Overview Dashboard (`Collected vs Invoiced` & Obsidian `Invoices Health`)
![Invotize Overview Dashboard](docs/screenshots/01-overview.png)

### Estimates Pipeline (Drag-and-Drop Kanban + Smart DP Conversion)
![Invotize Estimates Kanban](docs/screenshots/02-estimates.png)

### Invoices Master-Detail (Dark-Light Flow + Lifecycle Timeline + DP Milestones)
![Invotize Invoices Workspace](docs/screenshots/03-invoices.png)

### Clients & Payment Speed Intelligence (`Grade A–D` & Automated DP Policy)
![Invotize Clients Speed Intelligence](docs/screenshots/04-clients.png)

---

## License

Released under the [MIT License](LICENSE).
