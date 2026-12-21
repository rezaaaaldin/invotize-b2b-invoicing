# Product Requirements Document (PRD) — Invotize

| Field | Value |
| :--- | :--- |
| **Product Name** | **Invotize** |
| **Version** | `v1.0` (Fullstack Portfolio Release) |
| **Document Status** | Draft for Review |
| **Document Status** | Implemented (`v1.0`) |
| **UI Language & Currency** | English UI · Indonesian Rupiah (`Rp` / IDR) |
| **Tech Stack** | Next.js (App Router), TypeScript, Tailwind CSS, Prisma ORM, SQLite (PostgreSQL-ready) |

---

## 1. Executive Summary & Problem Statement

### 1.1 Background
B2B service businesses—such as digital agencies, software houses, contractors, and consultants—rarely receive instant point-of-sale payment. Revenue moves through a multi-step lifecycle: **quotation (*Estimate*) → client approval → invoicing (often with Down Payment / installment terms) → payment follow-up → cash collection**.

In practice, many small-to-medium companies still manage this workflow across scattered spreadsheets and static PDFs, causing four recurring problems:
1. **Pipeline Leakage**: Accepted quotes sit unbilled or expire without timely follow-up.
2. **Revenue vs. Cashflow Blind Spots**: Leaders track total *invoiced* revenue while missing how much cash has actually been *collected*, leading to liquidity crunches.
3. **Awkward Down Payment (DP) Tracking**: Standard invoicing tools assume single lump-sum payments, forcing teams to manually split DP, progress, and final settlement invoices.
4. **Zero Client Payment Intelligence**: Teams offer generous payment terms to chronically late payers because historical payment speed is never measured or surfaced during billing.

### 1.2 Product Solution
**Invotize** is a calm, high-clarity fullstack invoicing and revenue management platform that unifies the entire quote-to-cash workflow in one workspace. Built with a clean editorial monochrome interface inspired by luxury wellness dashboards, Invotize combines:
- Real-time **`Collected vs Invoiced`** cashflow visibility and **`Invoices Health`** scoring,
- A visual **Estimates Kanban & List pipeline** with 1-click **`Convert to Invoice`**,
- Native **Down Payment (DP) & Installment Milestone** scheduling and partial payment tracking, and
- Automated **Client Payment Speed Scoring (`0–100`, Grade `A–D`)** that actively recommends safer DP percentages before issuing an invoice.

---

## 2. Target Users & Personas

| Persona | Role | Primary Goals in Invotize |
| :--- | :--- | :--- |
| **Agency Founder / Owner** | Business decision-maker | Check morning cashflow health, overdue exposure, and `Collected vs Invoiced` trends in under 10 seconds. |
| **Account / Sales Lead** | Deal & proposal manager | Track open estimates across `Draft → Waiting → Accepted → Declined`, monitor `Win Rate`, and convert won deals cleanly. |
| **Finance Administrator** | Billing & receivables ops | Schedule DP/installment milestones, record incoming transfers, track invoice lifecycle events, and evaluate slow-paying clients. |

---

## 3. Core Modules & Functional Requirements

### 3.1 Authentication & Workspace Access
- **FR-AUTH-01**: Users can register a new workspace with Full Name, Company Name, Email, and Password (minimum 8 characters, hashed with `bcryptjs`).
- **FR-AUTH-02**: Users can sign in with Email and Password; authenticated sessions use HTTP-only signed JWT cookies (`SameSite=Lax`).
- **FR-AUTH-03**: The `/login` screen provides a prominent **1-Click Demo Workspace** button that signs into a pre-seeded realistic B2B account (`Noor Pratama — Invotize Studio`) so portfolio reviewers can explore all features immediately.
- **FR-AUTH-04**: All `/api/*` business endpoints and app routes (`/`, `/estimates`, `/invoices`, `/clients`) enforce authentication and scope all queries strictly to the logged-in `userId`.

### 3.2 Overview Dashboard (`/`)
- **FR-DASH-01**: Personalized header greeting (`Good morning, <Name>`) with live date, overdue summary callout (count + total overdue IDR), and quick **`+ New Invoice`** action.
- **FR-DASH-02 (`Collected vs Invoiced` Chart)**: Interactive dual-series chart comparing monthly **Collected** (solid curve with subtle gradient mist) vs. **Invoiced** (dashed curve) with live **`3 Months`** and **`12 Months`** range toggles and hover tooltips showing exact IDR figures.
- **FR-DASH-03 (`Invoices Health` Obsidian Panel)**: High-contrast dark card displaying a radial arc gauge (`0–100`) with health status label plus 3 key breakdown rows (`Collection Rate`, `On-Time Rate`, `Overdue Ratio`).
- **FR-DASH-04 (Bottom KPI Strip)**: 4 cards summarizing `Collected This Month` (atmospheric mist-gradient callout card), `Pending / Awaiting Payment`, `Overdue Exposure`, and `Active Estimates Pipeline`—each featuring a circular `↗` deep-link arrow and bespoke minimal micro-visualization.

### 3.3 Estimates Pipeline (`/estimates`)
- **FR-EST-01 (Live KPI Strip)**: 4 reactive summary cards: `In Pipeline`, `Ready to Invoice`, `Expiring This Week`, and `Win Rate` (with visual tick-bar indicator). Values recalculate immediately after any status transition or creation.
- **FR-EST-02 (Dual View Modes)**: Seamless toggle between **`Board`** (4-column Kanban: `Draft`, `Waiting on Client`, `Accepted`, `Declined`) and **`List`** (searchable, status-filterable data table).
- **FR-EST-03 (Drag-and-Drop + Undo)**: Users can drag estimate cards across columns (persisted via `PATCH /api/estimates/[id]/status`). Moving a card displays a bottom obsidian toast notification (`"EST-109 moved to Accepted"`) with a functional **`Undo`** button that reverts the database state.
- **FR-EST-04 (`+ New Estimate`)**: Modal form allowing selection of a client, title, validity date, tax rate (default `11%` PPN), and dynamic line items with live IDR subtotal/tax/total preview.
- **FR-EST-05 (`Convert to Invoice` with Smart DP Recommendation)**: Every unconverted card in `Accepted` displays a prominent **`Convert to Invoice`** CTA. Clicking it opens a conversion modal that:
  - Displays the client's **Payment Speed Grade & Avg. Pay Days** along with an automated **DP Recommendation banner** (see Section 4.5).
  - Allows choosing **`Full Payment (100%)`** or **`Down Payment / Installments`** with presets (`30% DP / 70% Final`, `50% DP / 50% Final`, `30% / 40% / 30%`) or custom splits with individual milestone due dates.
  - Atomically creates the Invoice, copies line items, generates `PaymentMilestone` records, records the initial `CREATED` event, and locks the Estimate against duplicate conversion.

### 3.4 Invoices & DP Milestone Tracking (`/invoices`)
- **FR-INV-01 (Top KPI Strip)**: 4 cards: `Total Invoiced` (with paid/pending/overdue proportional bar), `Paid`, `Due in Next 14 Days`, and `Average Pay Time` (in days with mini sparkline).
- **FR-INV-02 (Dark-Light Master-Detail Split View)**:
  - **Left Panel (`Recent Flow` — Obsidian Dark)**: Searchable, filterable invoice list (`All`, `Paid`, `Partial / DP`, `Pending`, `Overdue`) showing client avatar, invoice number, IDR amount, status dot, and DP progress chip (e.g., `DP 30% Paid`).
  - **Right Panel (Clean White Detail Canvas)**: Displays selected invoice header, status actions (`Mark as Sent`, `Mark as Viewed`, `Print / Save PDF`), full line-item breakdown with subtotal & PPN tax, and the 2 core trackers below.
- **FR-INV-03 (Horizontal Lifecycle Timeline)**: Dynamic visual milestone track backed by `InvoiceEvent` rows:
  `Created → Sent → Viewed → DP Paid → Settled` (adapting cleanly for full-payment invoices and flagging `Overdue` when past due).
- **FR-INV-04 (Payment Milestones / DP Breakdown & Recording)**:
  - Displays overall collection progress via a fine ruler progress bar (`Rp X collected of Rp Y`).
  - Lists each scheduled milestone (label, percentage, IDR amount, due date, status badge).
  - **`+ Record Payment`** modal allows settling a specific milestone (pre-filled with that milestone's exact remaining IDR amount) or entering a custom partial payment, with payment date, method (`Bank Transfer`, `Virtual Account`, `QRIS`), and reference number.
- **FR-INV-05 (`+ New Invoice`)**: Create standalone invoices directly (with both `Full` and `DP / Installments` schemes + Smart DP Recommendation).
- **FR-INV-06 (Printable Invoice View)**: Clean print-optimized invoice sheet accessible from the detail panel for saving as PDF (`window.print()`).

### 3.5 Clients & Payment Speed Intelligence (`/clients`)
- **FR-CLI-01 (Top KPI Strip)**: `Total Active Clients`, `Avg. Company Pay Time`, `Fastest Payer` (atmospheric mist-gradient card), and `Slow / At-Risk Payers`.
- **FR-CLI-02 (Client Directory & Speed Score Cards)**: Searchable, grade-filterable (`All`, `Grade A`, `Grade B`, `Grade C/D`, `New`) list displaying each client's **Payment Speed Score (`0–100`)**, **Grade badge (`A`–`D`)**, 5-dot speed rating, average pay days, total billed IDR, and active unpaid/DP balance.
- **FR-CLI-03 (Client Detail View)**: Selecting a client reveals full contact info, payment reliability breakdown (`Avg. Pay Days`, `On-Time Rate`, `Active Overdue`), **Recommended DP Policy**, settlement-time trend sparkline, and linked Estimates & Invoices history.
- **FR-CLI-04 (Client CRUD)**: Users can create new clients (`+ New Client`) and edit existing client details.

---

## 4. Core Business Rules & Calculation Formulas

### 4.1 Currency & Tax Precision (IDR)
- All monetary values are stored as whole Indonesian Rupiah numbers (`Float` rounded via `Math.round()` in SQLite/Prisma to avoid both floating-point cents and 32-bit `Int` overflow above `Rp 2,14B`).
- Display formatting uses Indonesian grouping: `Rp 185.400.000` (and compact chart axis labels such as `Rp 45,2M` or `Rp 1,2B`).
- Tax calculation per Estimate/Invoice:
  - `lineTotal = Math.round(quantity * unitPrice)`
  - `subtotal = sum(lineTotal)`
  - `taxAmount = Math.round(subtotal * (taxRate / 100))` *(default `taxRate = 11` for Indonesian PPN)*
  - `total = subtotal + taxAmount`

### 4.2 DP / Installment Milestone Split & Rounding Guarantee
- A `FULL` invoice generates 1 milestone (`100%`, due on `invoice.dueDate`).
- An `INSTALLMENT` invoice supports `2` to `4` milestones.
- Validation: every milestone percentage must be a positive integer (`>= 1`) and `sum(percentages) === 100`.
- **Zero-drift rounding rule**:
  - For milestones `1` to `n - 1`: `amount_i = Math.round(total * (percentage_i / 100))`
  - For final milestone `n`: `amount_n = total - sum(amount_1 ... amount_{n-1})`
  - This guarantees `sum(milestone.amount) === invoice.total` down to the exact Rupiah.

### 4.3 Payment Recording & Invoice State Machine
- Allowed Invoice statuses: `DRAFT`, `SENT`, `VIEWED`, `PARTIALLY_PAID`, `PAID`, `OVERDUE`.
- Recording a payment executes inside a **single atomic Prisma `$transaction`**:
  1. Rejects if `amount <= 0` or `amount > (invoice.total - invoice.amountPaid)`.
  2. Inserts `PaymentRecord` and increments `invoice.amountPaid`.
  3. If tied to a `PaymentMilestone` (or auto-allocated sequentially to the earliest unpaid milestone(s)), marks milestone(s) `PAID` with `paidAt` once fully covered.
  4. State transition:
     - If `newAmountPaid >= invoice.total` → `status = PAID`, `paidAt = payment.paidAt`, remaining milestones marked `PAID`, appends `PAID` event.
     - Else (`0 < newAmountPaid < invoice.total`) → `status = PARTIALLY_PAID`, appends `DP_PAID` (if this settles the first milestone of an installment invoice) or `PAYMENT_RECORDED` event.
- **Overdue Determination**: Any invoice with status in `{SENT, VIEWED, PARTIALLY_PAID}` whose `dueDate < startOfToday` (or that has an unpaid milestone past its milestone `dueDate`) is surfaced as `OVERDUE`.

### 4.4 Estimate Conversion Lock
- Only estimates in status `ACCEPTED` can invoke `POST /api/estimates/[id]/convert`.
- Once converted (`convertedInvoiceId` is set):
  - Re-converting is rejected (`409 Conflict`).
  - The card CTA switches from **`Convert to Invoice`** to **`View Invoice ↗`**.
  - Dragging a converted estimate out of `Accepted` is prevented to preserve audit integrity.

### 4.5 Client Payment Speed Score (`0–100`) & Smart DP Policy
Calculated dynamically server-side from each client's non-draft invoice history:
- **Unrated / New Client**: If a client has `0` paid invoices and `0` overdue invoices → `score = null`, `grade = "NEW"`, default recommendation: **`30% DP + 70% Final`**.
- **Rated Client Formula**:
  1. **Average Pay Days (`avgPayDays`)**: Mean days between `sentAt` (fallback `issueDate`) and `paidAt` across all `PAID` invoices (minimum `1` day). If only overdue invoices exist (0 paid), `avgPayDays` uses days elapsed since `sentAt`.
  2. **Speed Score (`0–50 pts`)**:
     - `avgPayDays <= 5` → `50`
     - `avgPayDays >= 30` → `0`
     - Otherwise: `Math.round(50 * (1 - (avgPayDays - 5) / 25))`
  3. **On-Time Score (`0–50 pts`)**:
     - Evaluated across all `PAID` and currently `OVERDUE` invoices.
     - A `PAID` invoice is on-time if `paidAt <= dueDate`.
     - `onTimePts = Math.round((onTimeCount / evaluatedCount) * 50)`
  4. **Overdue Penalty**: `-10 pts` per currently `OVERDUE` invoice.
  5. **Final Score**: `clamp(speedPts + onTimePts - overduePenalty, 0, 100)`.

| Score Range | Grade | Label | Smart DP Recommendation (in Convert Modal) |
| :--- | :---: | :--- | :--- |
| `85 – 100` | **A** | Fast & Reliable | Full Payment (Net 14) or `30% DP / 70% Final` |
| `65 – 84` | **B** | Standard Payer | `30% DP / 70% Final` |
| `45 – 64` | **C** | Slow Payer | **`50% DP / 50% Final`** *(recommended)* |
| `0 – 44` | **D** | High Risk | **`50% DP + Progress Splits`** *(strongly recommended)* |
| `null` | **NEW** | New Client | `30% DP / 70% Final` *(standard onboarding terms)* |

### 4.6 Dashboard `Invoices Health` Score (`0–100`)
- Computed across non-draft invoices:
  - `collectionRate = totalCollected / totalInvoiced` *(weight: 50%)*
  - `onTimeRate = onTimePaidInvoices / totalEvaluatedInvoices` *(weight: 35%)*
  - `nonOverdueRatio = 1 - (overdueInvoices / activeAndPaidInvoices)` *(weight: 15%)*
  - `healthScore = Math.round((collectionRate * 50) + (onTimeRate * 35) + (nonOverdueRatio * 15))`
- Thresholds: `Healthy (75–100)`, `Moderate (50–74)`, `Needs Attention (0–49)`.

---

## 5. Design System & UX Requirements

Invotize retains the **information architecture and page layouts of [ideas.mp4](file:///d:/portofolioProjects/web1/ideas.mp4)** while adopting the **visual theme of [ideas-2.png](file:///d:/portofolioProjects/web1/ideas-2.png)**:

| Token / Element | Specification |
| :--- | :--- |
| **Page Canvas** | `#F5F6F8` (cool pearl alabaster) |
| **Card Surface (Light)** | `#FFFFFF`, `rounded-[24px]`, hairline `1px solid rgba(15,16,18,0.05)`, soft ambient shadow |
| **Panel Surface (Dark)** | `#0B0C0E` (deep obsidian) for `Invoices Health` & `Invoices` left sidebar (`Recent Flow`) |
| **Primary Chrome** | `#111214` (ink black) active navbar pill, primary buttons, and `36px` circular `↗` card corner buttons |
| **Atmospheric Accent Cards** | Muted organic multi-stop gradients (slate-blue + warm sand mist, smoky sage, dusky copper) with subtle glass rim |
| **Typography** | `Plus Jakarta Sans` — light/regular (`300`/`400`) for display titles & hero IDR figures (`tabular-nums`), medium (`500`) for UI labels |
| **Micro-Visualizations** | Bespoke thin-stroke SVGs: node-dot curves, dot matrices, ruler tick-bars, 5-dot speed ratings, and obsidian radial arc gauge |

---

## 6. Non-Functional & Portfolio Quality Requirements

- **Security**: Passwords hashed via `bcryptjs` (cost 10); HTTP-only JWT cookie; server-side payload validation on all mutating routes; strict `userId` ownership checks on every read/write/delete.
- **Data Integrity**: Transactional writes for Estimate→Invoice conversion and Payment recording; deterministic Rupiah rounding.
- **Database Portability**: Prisma schema avoids SQLite-only raw SQL so switching to PostgreSQL (Neon/Supabase) requires only updating `datasource.provider` and `DATABASE_URL`.
- **Seed Experience**: `prisma/seed.ts` populates 12 months of realistic Indonesian B2B data (8 clients across Grades A/B/C, 10 estimates across all 4 Kanban columns, and 18+ invoices covering Paid, DP Partially Paid, Pending, and Overdue states).
- **Accessibility**: Keyboard-accessible modals (`Escape` to close, focus management), semantic HTML landmarks, `tabular-nums` alignment, and clear contrast on both alabaster and obsidian surfaces.

---

## 7. Out of Scope for v1.0 (Future Roadmap)

- Real payment gateway integrations (Midtrans / Xendit webhooks)
- Automated scheduled email / WhatsApp reminder delivery via cron
- Multi-currency FX conversion (USD/SGD alongside IDR)
- Multi-user organization roles & permissions (RBAC)
- Client-facing unauthenticated public payment portal

---

## 8. Acceptance Criteria (Definition of Done)

- [ ] **Auth**: User can register a new account, log out, log back in, and also access the pre-seeded workspace via 1-click **Demo Account**.
- [ ] **Overview**: `3 Months` / `12 Months` toggle reloads real aggregated DB data; Obsidian `Invoices Health` radial gauge and 4 KPI cards reflect live payments.
- [ ] **Estimates**: Dragging a card to `Accepted` persists to SQLite, updates `Ready to Invoice` & `Win Rate` live, and shows a working **`Undo`** toast; `Board` / `List` switch and `+ New Estimate` work cleanly.
- [ ] **Convert + DP**: Converting an accepted estimate displays the client's real Payment Speed Grade & Smart DP Recommendation, creates the Invoice + exact-sum `PaymentMilestone` rows in one DB transaction, and prevents duplicate conversion.
- [ ] **Invoices**: Selecting items in the dark `Recent Flow` sidebar updates the right detail panel, horizontal lifecycle timeline, and DP milestone progress bar; recording a DP payment updates milestone status, invoice status, dashboard totals, and the client's speed score.
- [ ] **Clients**: Displays accurate dynamically calculated Speed Scores (`0–100`) & Grades (`A`–`D`), 5-dot indicators, DP policy recommendations, full client invoice/estimate history, and working client creation/editing.
- [ ] **Quality Gate**: Automated math/scoring verification passes, `npx tsc --noEmit` and `npm run build` succeed cleanly, and end-to-end flows are verified in a real browser.
- [x] **Auth**: User can register a new account, log out, log back in, and also access the pre-seeded workspace via 1-click **Demo Account**.
- [x] **Overview**: `3 Months` / `12 Months` toggle reloads real aggregated DB data; Obsidian `Invoices Health` radial gauge and 4 KPI cards reflect live payments.
- [x] **Estimates**: Dragging a card to `Accepted` persists to SQLite, updates `Ready to Invoice` & `Win Rate` live, and shows a working **`Undo`** toast; `Board` / `List` switch and `+ New Estimate` work cleanly.
- [x] **Convert + DP**: Converting an accepted estimate displays the client's real Payment Speed Grade & Smart DP Recommendation, creates the Invoice + exact-sum `PaymentMilestone` rows in one DB transaction, and prevents duplicate conversion.
- [x] **Invoices**: Selecting items in the dark `Recent Flow` sidebar updates the right detail panel, horizontal lifecycle timeline, and DP milestone progress bar; recording a DP payment updates milestone status, invoice status, dashboard totals, and the client's speed score.
- [x] **Clients**: Displays accurate dynamically calculated Speed Scores (`0–100`) & Grades (`A`–`D`), 5-dot indicators, DP policy recommendations, full client invoice/estimate history, and working client creation/editing.
- [x] **Quality Gate**: Automated math/scoring verification passes, `npx tsc --noEmit`, `npm run lint`, and `npm run build` succeed cleanly, and end-to-end SSR/API flows are verified.
