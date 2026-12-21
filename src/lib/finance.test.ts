import assert from "node:assert/strict";
import {
  buildMilestones,
  computeClientMetrics,
  computeInvoicesHealth,
  computeLineTotals,
  formatIDR,
  formatIDRCompact,
} from "./finance";

// 1. IDR formatting
assert.equal(formatIDR(185400000), "Rp 185.400.000");
assert.equal(formatIDR(0), "Rp 0");
assert.equal(formatIDR(-2500000), "-Rp 2.500.000");
assert.equal(formatIDRCompact(1250000000), "Rp 1,25B");
assert.equal(formatIDRCompact(45200000), "Rp 45,2M");

// 2. PPN 11% tax computation
const calc = computeLineTotals(
  [
    { description: "UI/UX Design", quantity: 1, unitPrice: 20_000_000 },
    { description: "Frontend Build", quantity: 2, unitPrice: 15_000_000 },
  ],
  11
);
assert.equal(calc.subtotal, 50_000_000);
assert.equal(calc.taxAmount, 5_500_000);
assert.equal(calc.total, 55_500_000);

// 3. Zero-drift DP milestone rounding check
const trickyTotal = 33_333_333;
const milestones = buildMilestones(trickyTotal, "INSTALLMENT", [
  { label: "DP 30%", percentage: 30, dueDate: "2026-12-05" },
  { label: "Progress 40%", percentage: 40, dueDate: "2026-12-15" },
  { label: "Final 30%", percentage: 30, dueDate: "2026-12-30" },
]);
const milestoneSum = milestones.reduce((s, m) => s + m.amount, 0);
assert.equal(milestoneSum, trickyTotal);
assert.equal(milestones.length, 3);

// 4. Client Payment Speed Score — Grade A vs Grade C vs New
const now = new Date("2026-12-01T12:00:00Z");

const fastClient = computeClientMetrics(
  [
    {
      status: "PAID",
      paymentScheme: "FULL",
      total: 40_000_000,
      amountPaid: 40_000_000,
      issueDate: "2026-10-01",
      sentAt: "2026-10-01",
      dueDate: "2026-10-15",
      paidAt: "2026-10-04", // 3 days, on-time
    },
    {
      status: "PAID",
      paymentScheme: "FULL",
      total: 60_000_000,
      amountPaid: 60_000_000,
      issueDate: "2026-11-01",
      sentAt: "2026-11-01",
      dueDate: "2026-11-15",
      paidAt: "2026-11-05", // 4 days, on-time
    },
  ],
  now
);
assert.equal(fastClient.grade, "A");
assert.equal(fastClient.score, 100);
assert.equal(fastClient.recommendedPreset, "full");

const slowClient = computeClientMetrics(
  [
    {
      status: "PAID",
      paymentScheme: "FULL",
      total: 35_000_000,
      amountPaid: 35_000_000,
      issueDate: "2026-09-01",
      sentAt: "2026-09-01",
      dueDate: "2026-09-15",
      paidAt: "2026-09-21", // 20 days, late
    },
    {
      status: "SENT",
      paymentScheme: "INSTALLMENT",
      total: 50_000_000,
      amountPaid: 15_000_000,
      issueDate: "2026-11-01",
      sentAt: "2026-11-01",
      dueDate: "2026-11-20", // overdue as of Dec 1
      paidAt: null,
    },
  ],
  now
);
assert.ok(slowClient.grade === "C" || slowClient.grade === "D");
assert.ok(slowClient.recommendedDpPct >= 50);

const newClient = computeClientMetrics([], now);
assert.equal(newClient.grade, "NEW");
assert.equal(newClient.score, null);
assert.equal(newClient.recommendedPreset, "dp30");

// 5. Invoices Health Score
const health = computeInvoicesHealth(
  [
    {
      status: "PAID",
      paymentScheme: "FULL",
      total: 100_000_000,
      amountPaid: 100_000_000,
      issueDate: "2026-11-01",
      sentAt: "2026-11-01",
      dueDate: "2026-11-15",
      paidAt: "2026-11-10",
    },
  ],
  now
);
assert.equal(health.score, 100);
assert.equal(health.label, "Healthy");

console.log("All Invotize finance & scoring checks passed.");
