import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

function daysAgo(days: number): Date {
  const d = new Date();
  d.setHours(9, 30, 0, 0);
  d.setDate(d.getDate() - days);
  return d;
}

function daysFromNow(days: number): Date {
  return daysAgo(-days);
}

function monthsAgoDate(monthsAgo: number, dayOfMonth = 10): Date {
  const d = new Date();
  d.setHours(10, 0, 0, 0);
  d.setDate(1);
  d.setMonth(d.getMonth() - monthsAgo);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(dayOfMonth, lastDay));
  return d;
}

function addDaysTo(base: Date, days: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

export async function seedDemoWorkspace() {
  const demoEmail = "noor@invotize.id";
  const demoUserId = "invotize-demo-user";

  // Idempotent clean reset for demo user with a stable ID so dev sessions never break
  await prisma.user.deleteMany({
    where: { OR: [{ email: demoEmail }, { id: demoUserId }] },
  });

  const passwordHash = await bcrypt.hash("demo1234", 10);

  const user = await prisma.user.create({
    data: {
      id: demoUserId,
      name: "Noor Pratama",
      email: demoEmail,
      passwordHash,
      companyName: "Invotize Studio",
      bankName: "Bank Central Asia (BCA)",
      bankAccount: "8290-4412-88 · PT Invotize Studio",
    },
  });

  // 8 Realistic Indonesian B2B Clients across Grades A, B, C, and NEW
  const clientsData = [
    {
      key: "nusantara",
      name: "PT Nusantara Digital",
      contactName: "Raka Mahendra",
      email: "finance@nusantaradigital.co.id",
      phone: "+62 21 5091 2201",
      industry: "SaaS & Technology",
      address: "SCBD Lot 14, South Jakarta",
    },
    {
      key: "cakra",
      name: "Studio Cakra Creative",
      contactName: "Nadia Kusuma",
      email: "nadia@studiocakra.id",
      phone: "+62 22 4208 1190",
      industry: "Brand & Design Agency",
      address: "Jl. Braga No. 88, Bandung",
    },
    {
      key: "mandiri",
      name: "PT Mandiri Logistik",
      contactName: "Budi Santoso",
      email: "ap@mandirilogistik.id",
      phone: "+62 21 8892 4410",
      industry: "Supply Chain & Logistics",
      address: "Jl. Yos Sudarso Kav. 21, North Jakarta",
    },
    {
      key: "karya",
      name: "Karya Arsitek Studio",
      contactName: "Dewi Lestari",
      email: "dewi@karyaarsitek.id",
      phone: "+62 361 847 9201",
      industry: "Architecture & Interior",
      address: "Jl. Sunset Road No. 42, Bali",
    },
    {
      key: "sora",
      name: "Sora Hospitality Group",
      contactName: "Arif Wijaya",
      email: "finance@sorahospitality.id",
      phone: "+62 21 2995 7710",
      industry: "Hospitality & Hotels",
      address: "Mega Kuningan Barat, South Jakarta",
    },
    {
      key: "bintang",
      name: "Bintang Retail Group",
      contactName: "Hendra Gunawan",
      email: "billing@bintangretail.co.id",
      phone: "+62 31 5312 8820",
      industry: "Modern Retail",
      address: "Jl. Basuki Rahmat No. 112, Surabaya",
    },
    {
      key: "sinar",
      name: "CV Sinar Abadi",
      contactName: "Taufik Hidayat",
      email: "accounting@sinarabadi.id",
      phone: "+62 24 8412 3309",
      industry: "Industrial Distribution",
      address: "Kawasan Industri Candi, Semarang",
    },
    {
      key: "sentosa",
      name: "PT Sentosa Energi",
      contactName: "Dimas Prawira",
      email: "procurement@sentosaenergi.co.id",
      phone: "+62 21 7590 6621",
      industry: "Energy & Engineering",
      address: "TB Simatupang Kav. 9, South Jakarta",
    },
  ];

  const clientMap: Record<string, string> = {};
  for (const c of clientsData) {
    const created = await prisma.client.create({
      data: {
        userId: user.id,
        name: c.name,
        contactName: c.contactName,
        email: c.email,
        phone: c.phone,
        industry: c.industry,
        address: c.address,
      },
    });
    clientMap[c.key] = created.id;
  }

  // Helper to create realistic invoices with items, milestones, payments, and events
  interface SeedInvoiceConfig {
    number: string;
    clientKey: string;
    title: string;
    issueDate: Date;
    dueOffsetDays: number;
    scheme: "FULL" | "INSTALLMENT";
    items: Array<{ description: string; quantity: number; unitPrice: number }>;
    state: "PAID" | "PARTIAL_DP" | "SENT" | "VIEWED" | "OVERDUE" | "OVERDUE_PARTIAL";
    payAfterDays?: number;
    dpPercent?: number;
    stages?: Array<{ label: string; percentage: number; offsetDays: number; paidAfterDays?: number }>;
  }

  const invoiceSeeds: SeedInvoiceConfig[] = [
    // Months 11..2 ago — rich historical paid invoices for 12-month Collected vs Invoiced chart & Client Scores
    {
      number: "INV-201",
      clientKey: "nusantara",
      title: "Enterprise Design System v2",
      issueDate: monthsAgoDate(11, 8),
      dueOffsetDays: 14,
      scheme: "FULL",
      state: "PAID",
      payAfterDays: 3,
      items: [
        { description: "Component Token Architecture", quantity: 1, unitPrice: 42_000_000 },
        { description: "Figma Library & Documentation", quantity: 1, unitPrice: 28_000_000 },
      ],
    },
    {
      number: "INV-202",
      clientKey: "mandiri",
      title: "Fleet Tracking Dashboard UI",
      issueDate: monthsAgoDate(10, 12),
      dueOffsetDays: 14,
      scheme: "INSTALLMENT",
      state: "PAID",
      payAfterDays: 11,
      stages: [
        { label: "Down Payment (30%)", percentage: 30, offsetDays: 3, paidAfterDays: 2 },
        { label: "Final Settlement (70%)", percentage: 70, offsetDays: 14, paidAfterDays: 11 },
      ],
      items: [
        { description: "UX Research & Fleet Flow", quantity: 1, unitPrice: 30_000_000 },
        { description: "Web Dashboard Implementation", quantity: 1, unitPrice: 65_000_000 },
      ],
    },
    {
      number: "INV-203",
      clientKey: "cakra",
      title: "Agency Portfolio Web Revamp",
      issueDate: monthsAgoDate(9, 14),
      dueOffsetDays: 14,
      scheme: "FULL",
      state: "PAID",
      payAfterDays: 4,
      items: [
        { description: "Art Direction & Motion Design", quantity: 1, unitPrice: 36_000_000 },
        { description: "Next.js CMS Integration", quantity: 1, unitPrice: 34_000_000 },
      ],
    },
    {
      number: "INV-204",
      clientKey: "sinar",
      title: "B2B Distributor Catalog Portal",
      issueDate: monthsAgoDate(8, 7),
      dueOffsetDays: 14,
      scheme: "INSTALLMENT",
      state: "PAID",
      payAfterDays: 21,
      stages: [
        { label: "Down Payment (50%)", percentage: 50, offsetDays: 3, paidAfterDays: 6 },
        { label: "Final Settlement (50%)", percentage: 50, offsetDays: 14, paidAfterDays: 21 },
      ],
      items: [
        { description: "Catalog Database & Search API", quantity: 1, unitPrice: 48_000_000 },
        { description: "Order Request Portal", quantity: 1, unitPrice: 32_000_000 },
      ],
    },
    {
      number: "INV-205",
      clientKey: "sora",
      title: "Resort Direct Booking Experience",
      issueDate: monthsAgoDate(7, 11),
      dueOffsetDays: 14,
      scheme: "FULL",
      state: "PAID",
      payAfterDays: 5,
      items: [
        { description: "Booking Funnel UX/UI", quantity: 1, unitPrice: 45_000_000 },
        { description: "Payment & Availability Sync", quantity: 1, unitPrice: 55_000_000 },
      ],
    },
    {
      number: "INV-206",
      clientKey: "karya",
      title: "3D Showcase & Client Portal",
      issueDate: monthsAgoDate(6, 9),
      dueOffsetDays: 14,
      scheme: "INSTALLMENT",
      state: "PAID",
      payAfterDays: 10,
      stages: [
        { label: "Down Payment (30%)", percentage: 30, offsetDays: 3, paidAfterDays: 3 },
        { label: "Final Settlement (70%)", percentage: 70, offsetDays: 14, paidAfterDays: 10 },
      ],
      items: [
        { description: "Interactive Project Gallery", quantity: 1, unitPrice: 40_000_000 },
        { description: "Client Approval Room", quantity: 1, unitPrice: 25_000_000 },
      ],
    },
    {
      number: "INV-207",
      clientKey: "bintang",
      title: "Omnichannel Loyalty Mobile Web",
      issueDate: monthsAgoDate(5, 13),
      dueOffsetDays: 14,
      scheme: "INSTALLMENT",
      state: "PAID",
      payAfterDays: 12,
      stages: [
        { label: "Down Payment (30%)", percentage: 30, offsetDays: 3, paidAfterDays: 3 },
        { label: "Progress Milestone (40%)", percentage: 40, offsetDays: 10, paidAfterDays: 9 },
        { label: "Final Settlement (30%)", percentage: 30, offsetDays: 14, paidAfterDays: 12 },
      ],
      items: [
        { description: "Loyalty Points Engine UI", quantity: 1, unitPrice: 60_000_000 },
        { description: "QR Voucher Redemption Flow", quantity: 1, unitPrice: 44_000_000 },
      ],
    },
    {
      number: "INV-208",
      clientKey: "sentosa",
      title: "HSE Compliance Reporting Suite",
      issueDate: monthsAgoDate(4, 6),
      dueOffsetDays: 14,
      scheme: "INSTALLMENT",
      state: "PAID",
      payAfterDays: 24,
      stages: [
        { label: "Down Payment (50%)", percentage: 50, offsetDays: 4, paidAfterDays: 8 },
        { label: "Final Settlement (50%)", percentage: 50, offsetDays: 14, paidAfterDays: 24 },
      ],
      items: [
        { description: "Incident Audit Workflow", quantity: 1, unitPrice: 52_000_000 },
        { description: "Executive Compliance PDF Export", quantity: 1, unitPrice: 38_000_000 },
      ],
    },
    {
      number: "INV-209",
      clientKey: "nusantara",
      title: "Analytics Billing Micro-Frontend",
      issueDate: monthsAgoDate(3, 10),
      dueOffsetDays: 14,
      scheme: "FULL",
      state: "PAID",
      payAfterDays: 4,
      items: [
        { description: "Usage Metering Visualizations", quantity: 1, unitPrice: 58_000_000 },
        { description: "Subscription Tier Configurator", quantity: 1, unitPrice: 32_000_000 },
      ],
    },
    {
      number: "INV-210",
      clientKey: "cakra",
      title: "Interactive Campaign Microsite",
      issueDate: monthsAgoDate(2, 8),
      dueOffsetDays: 14,
      scheme: "FULL",
      state: "PAID",
      payAfterDays: 5,
      items: [
        { description: "Interactive WebGL Landing Page", quantity: 1, unitPrice: 46_000_000 },
        { description: "Lead Capture & Analytics", quantity: 1, unitPrice: 18_000_000 },
      ],
    },
    {
      number: "INV-211",
      clientKey: "mandiri",
      title: "Warehouse Barcode Scanner Web App",
      issueDate: monthsAgoDate(2, 19),
      dueOffsetDays: 14,
      scheme: "INSTALLMENT",
      state: "PAID",
      payAfterDays: 9,
      stages: [
        { label: "Down Payment (30%)", percentage: 30, offsetDays: 3, paidAfterDays: 2 },
        { label: "Final Settlement (70%)", percentage: 70, offsetDays: 14, paidAfterDays: 9 },
      ],
      items: [
        { description: "PWA Scanner Interface", quantity: 1, unitPrice: 44_000_000 },
        { description: "Inventory Sync Endpoints", quantity: 1, unitPrice: 36_000_000 },
      ],
    },
    {
      number: "INV-212",
      clientKey: "sora",
      title: "VIP Concierge Guest App",
      issueDate: monthsAgoDate(1, 7),
      dueOffsetDays: 14,
      scheme: "FULL",
      state: "PAID",
      payAfterDays: 6,
      items: [
        { description: "Guest Experience UI Design", quantity: 1, unitPrice: 48_000_000 },
        { description: "Room Service Request Engine", quantity: 1, unitPrice: 54_000_000 },
      ],
    },
    {
      number: "INV-213",
      clientKey: "nusantara",
      title: "Q4 Growth Experimentation Retainer",
      issueDate: daysAgo(18),
      dueOffsetDays: 14,
      scheme: "FULL",
      state: "PAID",
      payAfterDays: 3,
      items: [
        { description: "Conversion Audit & A/B Prototypes", quantity: 1, unitPrice: 55_000_000 },
        { description: "Performance Optimization Sprint", quantity: 1, unitPrice: 25_000_000 },
      ],
    },

    // Current active invoices: PARTIALLY PAID (DP Paid!), VIEWED, SENT, and 3 OVERDUE
    {
      number: "INV-214",
      clientKey: "mandiri",
      title: "Regional Shipment Control Tower",
      issueDate: daysAgo(12),
      dueOffsetDays: 22,
      scheme: "INSTALLMENT",
      state: "PARTIAL_DP",
      stages: [
        { label: "Down Payment (30%)", percentage: 30, offsetDays: 3, paidAfterDays: 2 },
        { label: "Progress Milestone (40%)", percentage: 40, offsetDays: 15 },
        { label: "Final Settlement (30%)", percentage: 30, offsetDays: 22 },
      ],
      items: [
        { description: "Live Dispatch Map & Alerts", quantity: 1, unitPrice: 72_000_000 },
        { description: "Driver SLA Analytics Module", quantity: 1, unitPrice: 48_000_000 },
      ],
    },
    {
      number: "INV-215",
      clientKey: "karya",
      title: "Bespoke Villa Configurator Platform",
      issueDate: daysAgo(9),
      dueOffsetDays: 18,
      scheme: "INSTALLMENT",
      state: "PARTIAL_DP",
      stages: [
        { label: "Down Payment (50%)", percentage: 50, offsetDays: 3, paidAfterDays: 3 },
        { label: "Final Settlement (50%)", percentage: 50, offsetDays: 18 },
      ],
      items: [
        { description: "Interactive Material Selector", quantity: 1, unitPrice: 50_000_000 },
        { description: "Instant Cost Estimator Engine", quantity: 1, unitPrice: 34_000_000 },
      ],
    },
    {
      number: "INV-216",
      clientKey: "cakra",
      title: "Annual Brand Showcase Microsite",
      issueDate: daysAgo(4),
      dueOffsetDays: 10,
      scheme: "FULL",
      state: "VIEWED",
      items: [
        { description: "Editorial Grid Layout & CMS", quantity: 1, unitPrice: 38_000_000 },
        { description: "Interactive Case Study Templates", quantity: 1, unitPrice: 22_000_000 },
      ],
    },
    {
      number: "INV-217",
      clientKey: "sora",
      title: "Spa & Dining Reservation Module",
      issueDate: daysAgo(2),
      dueOffsetDays: 12,
      scheme: "INSTALLMENT",
      state: "SENT",
      stages: [
        { label: "Down Payment (30%)", percentage: 30, offsetDays: 5 },
        { label: "Final Settlement (70%)", percentage: 70, offsetDays: 12 },
      ],
      items: [
        { description: "Table & Slot Scheduler UI", quantity: 1, unitPrice: 42_000_000 },
        { description: "Guest Reminder Notifications", quantity: 1, unitPrice: 18_000_000 },
      ],
    },

    // 3 Overdue Invoices (realistic overdue summary on Dashboard + lowers Grade C/D client scores)
    {
      number: "INV-218",
      clientKey: "sinar",
      title: "ERP Inventory Connector Phase 2",
      issueDate: daysAgo(26),
      dueOffsetDays: 14, // 12 days overdue
      scheme: "INSTALLMENT",
      state: "OVERDUE_PARTIAL",
      stages: [
        { label: "Down Payment (50%)", percentage: 50, offsetDays: 4, paidAfterDays: 5 },
        { label: "Final Settlement (50%)", percentage: 50, offsetDays: 14 },
      ],
      items: [
        { description: "Multi-Warehouse Sync Pipeline", quantity: 1, unitPrice: 46_000_000 },
        { description: "Stock Reconciliation Dashboard", quantity: 1, unitPrice: 24_000_000 },
      ],
    },
    {
      number: "INV-219",
      clientKey: "sentosa",
      title: "Field Inspection Tablet Portal",
      issueDate: daysAgo(29),
      dueOffsetDays: 14, // 15 days overdue
      scheme: "FULL",
      state: "OVERDUE",
      items: [
        { description: "Offline Inspection Checklist App", quantity: 1, unitPrice: 44_000_000 },
        { description: "Automated Compliance Summary", quantity: 1, unitPrice: 16_000_000 },
      ],
    },
    {
      number: "INV-220",
      clientKey: "bintang",
      title: "Store POS Promo Sync Tool",
      issueDate: daysAgo(19),
      dueOffsetDays: 14, // 5 days overdue
      scheme: "FULL",
      state: "OVERDUE",
      items: [
        { description: "Flash Promo Scheduler UI", quantity: 1, unitPrice: 28_000_000 },
        { description: "Outlet Sync Monitoring", quantity: 1, unitPrice: 14_000_000 },
      ],
    },
  ];

  const invoiceIdByNumber: Record<string, string> = {};

  for (const cfg of invoiceSeeds) {
    const subtotal = cfg.items.reduce((s, it) => s + Math.round(it.quantity * it.unitPrice), 0);
    const taxRate = 11;
    const taxAmount = Math.round(subtotal * (taxRate / 100));
    const total = subtotal + taxAmount;
    const dueDate = addDaysTo(cfg.issueDate, cfg.dueOffsetDays);
    const sentAt = addDaysTo(cfg.issueDate, 0);
    const viewedAt = cfg.state === "SENT" ? null : addDaysTo(cfg.issueDate, 1);

    // Build milestone amounts with exact rounding
    const rawStages =
      cfg.scheme === "FULL"
        ? [{ label: "Full Settlement (100%)", percentage: 100, offsetDays: cfg.dueOffsetDays, paidAfterDays: cfg.payAfterDays }]
        : cfg.stages!;

    let allocated = 0;
    const computedStages = rawStages.map((st, idx) => {
      const isLast = idx === rawStages.length - 1;
      const amount = isLast ? total - allocated : Math.round(total * (st.percentage / 100));
      allocated += amount;
      const isPaid =
        cfg.state === "PAID" ||
        ((cfg.state === "PARTIAL_DP" || cfg.state === "OVERDUE_PARTIAL") && idx === 0);
      const mDue = addDaysTo(cfg.issueDate, st.offsetDays);
      const mPaidAt = isPaid
        ? addDaysTo(cfg.issueDate, st.paidAfterDays ?? cfg.payAfterDays ?? 3)
        : null;
      return {
        order: idx + 1,
        label: st.label,
        percentage: st.percentage,
        amount,
        amountPaid: isPaid ? amount : 0,
        dueDate: mDue,
        status: isPaid ? "PAID" : mDue < new Date() ? "OVERDUE" : "PENDING",
        paidAt: mPaidAt,
      };
    });

    const amountPaid = computedStages.reduce((s, m) => s + m.amountPaid, 0);
    const finalStatus =
      cfg.state === "PAID"
        ? "PAID"
        : cfg.state === "OVERDUE" || cfg.state === "OVERDUE_PARTIAL"
          ? "OVERDUE"
          : cfg.state === "PARTIAL_DP"
            ? "PARTIALLY_PAID"
            : cfg.state;

    const paidAt =
      finalStatus === "PAID"
        ? addDaysTo(cfg.issueDate, cfg.payAfterDays ?? 7)
        : null;

    const invoice = await prisma.invoice.create({
      data: {
        userId: user.id,
        clientId: clientMap[cfg.clientKey],
        invoiceNumber: cfg.number,
        title: cfg.title,
        status: finalStatus,
        paymentScheme: cfg.scheme,
        subtotal,
        taxRate,
        taxAmount,
        total,
        amountPaid,
        issueDate: cfg.issueDate,
        dueDate,
        sentAt,
        viewedAt,
        paidAt,
        notes: "Thank you for partnering with Invotize Studio. Please include the invoice number on your transfer reference.",
        items: {
          create: cfg.items.map((it, idx) => ({
            description: it.description,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            total: Math.round(it.quantity * it.unitPrice),
            order: idx,
          })),
        },
        milestones: {
          create: computedStages,
        },
      },
      include: { milestones: { orderBy: { order: "asc" } } },
    });

    invoiceIdByNumber[cfg.number] = invoice.id;

    // Payment records for paid milestones
    const events: Array<{ type: string; label: string; createdAt: Date }> = [
      { type: "CREATED", label: "Invoice created", createdAt: cfg.issueDate },
      { type: "SENT", label: "Sent to client", createdAt: sentAt },
    ];

    if (viewedAt) {
      events.push({ type: "VIEWED", label: "Viewed by client", createdAt: viewedAt });
    }

    for (const m of invoice.milestones) {
      if (m.status === "PAID" && m.paidAt) {
        await prisma.paymentRecord.create({
          data: {
            invoiceId: invoice.id,
            milestoneId: m.id,
            amount: m.amountPaid,
            paidAt: m.paidAt,
            method: m.order === 1 ? "BANK_TRANSFER" : "VIRTUAL_ACCOUNT",
            referenceNo: `BCA-${cfg.number.replace("INV-", "")}0${m.order}`,
            notes: `${m.label} settled`,
          },
        });

        if (cfg.scheme === "INSTALLMENT" && m.order === 1 && finalStatus !== "PAID") {
          events.push({
            type: "DP_PAID",
            label: `${m.label} received`,
            createdAt: m.paidAt,
          });
        } else if (cfg.scheme === "INSTALLMENT" && m.order === 1) {
          events.push({
            type: "DP_PAID",
            label: `${m.label} received`,
            createdAt: m.paidAt,
          });
        }
      }
    }

    if (finalStatus === "PAID" && paidAt) {
      events.push({ type: "PAID", label: "Invoice fully settled", createdAt: paidAt });
    } else if (finalStatus === "OVERDUE") {
      events.push({
        type: "OVERDUE",
        label: "Payment past due date",
        createdAt: addDaysTo(dueDate, 1),
      });
    }

    await prisma.invoiceEvent.createMany({
      data: events.map((ev) => ({
        invoiceId: invoice.id,
        type: ev.type,
        label: ev.label,
        createdAt: ev.createdAt,
      })),
    });
  }

  // 10 Realistic Estimates across Draft, Sent, Accepted, and Declined
  const estimateSeeds = [
    {
      number: "EST-101",
      clientKey: "karya",
      title: "Boutique Resort Website & Booking",
      status: "DRAFT",
      issueDate: daysAgo(2),
      validUntil: daysFromNow(18),
      items: [
        { description: "Visual Direction & Editorial Prototype", quantity: 1, unitPrice: 32_000_000 },
        { description: "Fullstack Booking Integration", quantity: 1, unitPrice: 54_000_000 },
      ],
    },
    {
      number: "EST-102",
      clientKey: "bintang",
      title: "Executive Merchandising Analytics",
      status: "DRAFT",
      issueDate: daysAgo(1),
      validUntil: daysFromNow(20),
      items: [
        { description: "SKU Performance BI Dashboard", quantity: 1, unitPrice: 48_000_000 },
      ],
    },
    {
      number: "EST-103",
      clientKey: "nusantara",
      title: "AI Billing Assistant Integration",
      status: "SENT",
      issueDate: daysAgo(10),
      validUntil: daysFromNow(3), // Expiring this week!
      items: [
        { description: "Assistant Prompt & UI Workflow", quantity: 1, unitPrice: 45_000_000 },
        { description: "API Orchestration & Telemetry", quantity: 1, unitPrice: 35_000_000 },
      ],
    },
    {
      number: "EST-104",
      clientKey: "sora",
      title: "Multi-Property Loyalty Portal",
      status: "SENT",
      issueDate: daysAgo(9),
      validUntil: daysFromNow(5), // Expiring this week!
      items: [
        { description: "Member Tier & Rewards Dashboard", quantity: 1, unitPrice: 64_000_000 },
        { description: "PMS Sync Connector", quantity: 1, unitPrice: 38_000_000 },
      ],
    },
    {
      number: "EST-105",
      clientKey: "mandiri",
      title: "Driver Settlement & Incentive App",
      status: "SENT",
      issueDate: daysAgo(5),
      validUntil: daysFromNow(14),
      items: [
        { description: "Mobile Web Driver Portal", quantity: 1, unitPrice: 52_000_000 },
        { description: "Automated Payout Summary", quantity: 1, unitPrice: 28_000_000 },
      ],
    },
    {
      number: "EST-106",
      clientKey: "cakra",
      title: "Design Ops Component Audit",
      status: "SENT",
      issueDate: daysAgo(3),
      validUntil: daysFromNow(16),
      items: [
        { description: "Accessibility & Token Audit", quantity: 1, unitPrice: 26_000_000 },
      ],
    },
    {
      number: "EST-107",
      clientKey: "sinar",
      title: "B2B Wholesale Ordering Portal v2",
      status: "ACCEPTED",
      issueDate: daysAgo(11),
      validUntil: daysFromNow(9),
      // Unconverted Grade C client -> ideal to showcase Smart 50% DP Recommendation!
      items: [
        { description: "Tiered Wholesale Pricing Engine", quantity: 1, unitPrice: 58_000_000 },
        { description: "Automated Delivery Order PDFs", quantity: 1, unitPrice: 32_000_000 },
      ],
    },
    {
      number: "EST-108",
      clientKey: "nusantara",
      title: "Enterprise Onboarding Workspace",
      status: "ACCEPTED",
      issueDate: daysAgo(7),
      validUntil: daysFromNow(12),
      // Unconverted Grade A client -> showcases safe Full / 30% DP recommendation!
      items: [
        { description: "Interactive Workspace Setup Wizard", quantity: 1, unitPrice: 44_000_000 },
        { description: "Role & SSO Settings UI", quantity: 1, unitPrice: 26_000_000 },
      ],
    },
    {
      number: "EST-109",
      clientKey: "mandiri",
      title: "Regional Shipment Control Tower",
      status: "ACCEPTED",
      issueDate: daysAgo(16),
      validUntil: daysAgo(2),
      convertedInvoiceId: invoiceIdByNumber["INV-214"],
      items: [
        { description: "Live Dispatch Map & Alerts", quantity: 1, unitPrice: 72_000_000 },
        { description: "Driver SLA Analytics Module", quantity: 1, unitPrice: 48_000_000 },
      ],
    },
    {
      number: "EST-110",
      clientKey: "sentosa",
      title: "Legacy Intranet Visual Refresh",
      status: "DECLINED",
      issueDate: daysAgo(18),
      validUntil: daysAgo(4),
      items: [
        { description: "Intranet UI Kit Redesign", quantity: 1, unitPrice: 38_000_000 },
      ],
    },
  ];

  for (const est of estimateSeeds) {
    const subtotal = est.items.reduce((s, it) => s + Math.round(it.quantity * it.unitPrice), 0);
    const taxRate = 11;
    const taxAmount = Math.round(subtotal * (taxRate / 100));
    const total = subtotal + taxAmount;

    await prisma.estimate.create({
      data: {
        userId: user.id,
        clientId: clientMap[est.clientKey],
        estimateNumber: est.number,
        title: est.title,
        status: est.status,
        issueDate: est.issueDate,
        validUntil: est.validUntil,
        subtotal,
        taxRate,
        taxAmount,
        total,
        notes: "Valid for 14 days from issue date. Down payment schedule confirmed upon acceptance.",
        convertedInvoiceId: est.convertedInvoiceId ?? null,
        items: {
          create: est.items.map((it, idx) => ({
            description: it.description,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            total: Math.round(it.quantity * it.unitPrice),
            order: idx,
          })),
        },
      },
    });
  }

  console.log(`Seeded Invotize demo workspace (${demoEmail}) with 8 clients, 20 invoices, and 10 estimates.`);
  return user;
}

if (require.main === module) {
  seedDemoWorkspace()
    .catch((err) => {
      console.error("Seed failed:", err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
