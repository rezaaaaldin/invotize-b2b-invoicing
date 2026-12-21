export type ClientGrade = "A" | "B" | "C" | "D" | "NEW";
export type DpPresetKey = "full" | "dp30" | "dp50" | "split3";

export interface LineItemInput {
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface ComputedLineItem extends LineItemInput {
  total: number;
  order: number;
}

export interface MilestoneInput {
  label: string;
  percentage: number;
  dueDate: Date | string;
}

export interface ComputedMilestone {
  order: number;
  label: string;
  percentage: number;
  amount: number;
  dueDate: Date;
}

export interface ClientInvoiceSummary {
  status: string;
  paymentScheme: string;
  total: number;
  amountPaid: number;
  issueDate: Date | string;
  dueDate: Date | string;
  sentAt: Date | string | null;
  paidAt: Date | string | null;
  milestones?: Array<{
    status: string;
    dueDate: Date | string;
    amount: number;
    amountPaid: number;
  }>;
}

export interface ClientSpeedMetrics {
  score: number | null;
  grade: ClientGrade;
  gradeLabel: string;
  avgPayDays: number | null;
  onTimeRate: number | null;
  speedDots: number; // 0..5
  totalBilled: number;
  totalPaid: number;
  outstandingBalance: number;
  overdueCount: number;
  paidCount: number;
  invoiceCount: number;
  activeInstallmentCount: number;
  recommendedPreset: DpPresetKey;
  recommendedDpPct: number;
  recommendationTitle: string;
  recommendationReason: string;
  payDaysHistory: number[];
}

export const DP_PRESETS: Record<
  DpPresetKey,
  {
    key: DpPresetKey;
    label: string;
    shortLabel: string;
    scheme: "FULL" | "INSTALLMENT";
    stages: Array<{ label: string; percentage: number; offsetDays: number }>;
  }
> = {
  full: {
    key: "full",
    label: "Full Payment (100%)",
    shortLabel: "100% Full",
    scheme: "FULL",
    stages: [{ label: "Full Settlement (100%)", percentage: 100, offsetDays: 14 }],
  },
  dp30: {
    key: "dp30",
    label: "30% DP + 70% Final",
    shortLabel: "30 / 70 DP",
    scheme: "INSTALLMENT",
    stages: [
      { label: "Down Payment (30%)", percentage: 30, offsetDays: 3 },
      { label: "Final Settlement (70%)", percentage: 70, offsetDays: 21 },
    ],
  },
  dp50: {
    key: "dp50",
    label: "50% DP + 50% Final",
    shortLabel: "50 / 50 DP",
    scheme: "INSTALLMENT",
    stages: [
      { label: "Down Payment (50%)", percentage: 50, offsetDays: 3 },
      { label: "Final Settlement (50%)", percentage: 50, offsetDays: 21 },
    ],
  },
  split3: {
    key: "split3",
    label: "3-Stage (30% / 40% / 30%)",
    shortLabel: "30 / 40 / 30",
    scheme: "INSTALLMENT",
    stages: [
      { label: "Down Payment (30%)", percentage: 30, offsetDays: 3 },
      { label: "Progress Milestone (40%)", percentage: 40, offsetDays: 14 },
      { label: "Final Settlement (30%)", percentage: 30, offsetDays: 30 },
    ],
  },
};

export function formatIDR(amount: number): string {
  const rounded = Math.round(Number.isFinite(amount) ? amount : 0);
  const absFormatted = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return rounded < 0 ? `-Rp ${absFormatted}` : `Rp ${absFormatted}`;
}

export function formatIDRCompact(amount: number): string {
  const rounded = Math.round(Number.isFinite(amount) ? amount : 0);
  const sign = rounded < 0 ? "-" : "";
  const abs = Math.abs(rounded);

  if (abs >= 1_000_000_000) {
    const val = (abs / 1_000_000_000).toFixed(abs >= 10_000_000_000 ? 1 : 2);
    return `${sign}Rp ${val.replace(/\.0+$/, "").replace(".", ",")}B`;
  }
  if (abs >= 1_000_000) {
    const val = (abs / 1_000_000).toFixed(abs >= 100_000_000 ? 0 : 1);
    return `${sign}Rp ${val.replace(/\.0$/, "").replace(".", ",")}M`;
  }
  if (abs >= 1_000) {
    const val = Math.round(abs / 1_000);
    return `${sign}Rp ${val}K`;
  }
  return `${sign}Rp ${abs}`;
}

export function computeLineTotals(
  rawItems: LineItemInput[],
  rawTaxRate = 11
): {
  items: ComputedLineItem[];
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  total: number;
} {
  if (!rawItems.length) {
    throw new Error("At least one line item is required.");
  }

  const taxRate = Math.min(100, Math.max(0, Number(rawTaxRate) || 0));
  const items: ComputedLineItem[] = rawItems.map((item, idx) => {
    const description = String(item.description || "").trim();
    const quantity = Number(item.quantity);
    const unitPrice = Math.round(Number(item.unitPrice));

    if (!description) {
      throw new Error(`Item #${idx + 1} requires a description.`);
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new Error(`Item #${idx + 1} quantity must be greater than 0.`);
    }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new Error(`Item #${idx + 1} unit price must be 0 or greater.`);
    }

    return {
      description,
      quantity,
      unitPrice,
      total: Math.round(quantity * unitPrice),
      order: idx,
    };
  });

  const subtotal = items.reduce((sum, item) => sum + item.total, 0);
  const taxAmount = Math.round(subtotal * (taxRate / 100));
  const total = subtotal + taxAmount;

  return { items, subtotal, taxRate, taxAmount, total };
}

export function buildMilestones(
  totalAmount: number,
  scheme: "FULL" | "INSTALLMENT",
  rawMilestones: MilestoneInput[]
): ComputedMilestone[] {
  const total = Math.round(totalAmount);
  if (!Number.isFinite(total) || total <= 0) {
    throw new Error("Invoice total must be greater than 0.");
  }

  if (scheme === "FULL") {
    const due = rawMilestones[0]?.dueDate
      ? new Date(rawMilestones[0].dueDate)
      : addDays(new Date(), 14);
    return [
      {
        order: 1,
        label: rawMilestones[0]?.label?.trim() || "Full Settlement (100%)",
        percentage: 100,
        amount: total,
        dueDate: due,
      },
    ];
  }

  if (rawMilestones.length < 2 || rawMilestones.length > 4) {
    throw new Error("Installment scheme must have between 2 and 4 milestones.");
  }

  const pctSum = rawMilestones.reduce((sum, m) => sum + Math.round(m.percentage), 0);
  if (pctSum !== 100) {
    throw new Error(`Milestone percentages must total 100% (currently ${pctSum}%).`);
  }

  let allocated = 0;
  return rawMilestones.map((m, idx) => {
    const pct = Math.round(m.percentage);
    if (pct <= 0) {
      throw new Error(`Milestone #${idx + 1} percentage must be greater than 0%.`);
    }
    const isLast = idx === rawMilestones.length - 1;
    // Last milestone absorbs any rounding difference so sum(milestones) === total exactly
    const amount = isLast ? total - allocated : Math.round(total * (pct / 100));
    allocated += amount;

    return {
      order: idx + 1,
      label: m.label.trim() || `Milestone ${idx + 1} (${pct}%)`,
      percentage: pct,
      amount,
      dueDate: new Date(m.dueDate),
    };
  });
}

export function addDays(base: Date, days: number): Date {
  const copy = new Date(base);
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function diffDays(from: Date | string, to: Date | string): number {
  const a = new Date(from).getTime();
  const b = new Date(to).getTime();
  return Math.max(1, Math.round((b - a) / (1000 * 60 * 60 * 24)));
}

export function resolveInvoiceStatus(
  invoice: Pick<
    ClientInvoiceSummary,
    "status" | "total" | "amountPaid" | "dueDate" | "milestones"
  >,
  now: Date = new Date()
): string {
  if (invoice.status === "DRAFT") return "DRAFT";
  if (invoice.status === "PAID" || invoice.amountPaid >= invoice.total) return "PAID";

  const today = startOfDay(now);
  const duePassed = new Date(invoice.dueDate) < today;
  const milestoneOverdue = Boolean(
    invoice.milestones?.some(
      (m) => m.status !== "PAID" && m.amountPaid < m.amount && new Date(m.dueDate) < today
    )
  );

  if (duePassed || milestoneOverdue) return "OVERDUE";
  if (invoice.amountPaid > 0) return "PARTIALLY_PAID";
  return invoice.status;
}

export function computeClientMetrics(
  invoices: ClientInvoiceSummary[],
  now: Date = new Date()
): ClientSpeedMetrics {
  const activeInvoices = invoices.filter((inv) => inv.status !== "DRAFT");

  const totalBilled = activeInvoices.reduce((s, inv) => s + Math.round(inv.total), 0);
  const totalPaid = activeInvoices.reduce((s, inv) => s + Math.round(inv.amountPaid), 0);
  const outstandingBalance = Math.max(0, totalBilled - totalPaid);

  const paidInvoices = activeInvoices.filter(
    (inv) => resolveInvoiceStatus(inv, now) === "PAID" && inv.paidAt
  );
  const overdueInvoices = activeInvoices.filter(
    (inv) => resolveInvoiceStatus(inv, now) === "OVERDUE"
  );
  const activeInstallmentCount = activeInvoices.filter(
    (inv) =>
      inv.paymentScheme === "INSTALLMENT" &&
      resolveInvoiceStatus(inv, now) !== "PAID"
  ).length;

  const payDaysHistory = [...paidInvoices]
    .sort((a, b) => new Date(a.paidAt!).getTime() - new Date(b.paidAt!).getTime())
    .slice(-6)
    .map((inv) => diffDays(inv.sentAt || inv.issueDate, inv.paidAt!));

  if (paidInvoices.length === 0 && overdueInvoices.length === 0) {
    return {
      score: null,
      grade: "NEW",
      gradeLabel: "New Client",
      avgPayDays: null,
      onTimeRate: null,
      speedDots: 0,
      totalBilled,
      totalPaid,
      outstandingBalance,
      overdueCount: 0,
      paidCount: 0,
      invoiceCount: activeInvoices.length,
      activeInstallmentCount,
      recommendedPreset: "dp30",
      recommendedDpPct: 30,
      recommendationTitle: "Standard 30% Down Payment recommended",
      recommendationReason:
        "No settled payment history yet. Starting with a 30% DP protects early delivery costs.",
      payDaysHistory: [],
    };
  }

  let avgPayDays: number;
  if (paidInvoices.length > 0) {
    const totalDays = paidInvoices.reduce(
      (sum, inv) => sum + diffDays(inv.sentAt || inv.issueDate, inv.paidAt!),
      0
    );
    avgPayDays = Math.round(totalDays / paidInvoices.length);
  } else {
    const totalElapsed = overdueInvoices.reduce(
      (sum, inv) => sum + diffDays(inv.sentAt || inv.issueDate, now),
      0
    );
    avgPayDays = Math.round(totalElapsed / overdueInvoices.length);
  }

  const speedPts =
    avgPayDays <= 5
      ? 50
      : avgPayDays >= 30
        ? 0
        : Math.round(50 * (1 - (avgPayDays - 5) / 25));

  const evaluatedCount = paidInvoices.length + overdueInvoices.length;
  const onTimeCount = paidInvoices.filter(
    (inv) => new Date(inv.paidAt!).getTime() <= new Date(inv.dueDate).getTime()
  ).length;
  const onTimeRate = Math.round((onTimeCount / evaluatedCount) * 100);
  const onTimePts = Math.round((onTimeCount / evaluatedCount) * 50);

  const overduePenalty = overdueInvoices.length * 10;
  const score = Math.min(100, Math.max(0, speedPts + onTimePts - overduePenalty));

  let grade: ClientGrade;
  let gradeLabel: string;
  let speedDots: number;
  let recommendedPreset: DpPresetKey;
  let recommendedDpPct: number;
  let recommendationTitle: string;
  let recommendationReason: string;

  if (score >= 85) {
    grade = "A";
    gradeLabel = "Fast & Reliable";
    speedDots = 5;
    recommendedPreset = "full";
    recommendedDpPct = 0;
    recommendationTitle = "Safe for Full Payment (Net 14) or 30% DP";
    recommendationReason = `Averages ${avgPayDays} days to settle with a ${onTimeRate}% on-time rate (Grade A).`;
  } else if (score >= 65) {
    grade = "B";
    gradeLabel = "Standard Payer";
    speedDots = 4;
    recommendedPreset = "dp30";
    recommendedDpPct = 30;
    recommendationTitle = "30% Down Payment recommended";
    recommendationReason = `Averages ${avgPayDays} days to settle (${onTimeRate}% on-time, Grade B). A 30% DP keeps cashflow steady.`;
  } else if (score >= 45) {
    grade = "C";
    gradeLabel = "Slow Payer";
    speedDots = 2;
    recommendedPreset = "dp50";
    recommendedDpPct = 50;
    recommendationTitle = "50% Down Payment recommended";
    recommendationReason = `Averages ${avgPayDays} days to settle${overdueInvoices.length ? ` with ${overdueInvoices.length} overdue invoice(s)` : ""} (Grade C). Require 50% upfront.`;
  } else {
    grade = "D";
    gradeLabel = "High Risk";
    speedDots = 1;
    recommendedPreset = "split3";
    recommendedDpPct = 50;
    recommendationTitle = "50% DP + Milestone Splits strongly advised";
    recommendationReason = `Averages ${avgPayDays} days with frequent delays (Grade D). Gate work behind upfront & progress milestones.`;
  }

  return {
    score,
    grade,
    gradeLabel,
    avgPayDays,
    onTimeRate,
    speedDots,
    totalBilled,
    totalPaid,
    outstandingBalance,
    overdueCount: overdueInvoices.length,
    paidCount: paidInvoices.length,
    invoiceCount: activeInvoices.length,
    activeInstallmentCount,
    recommendedPreset,
    recommendedDpPct,
    recommendationTitle,
    recommendationReason,
    payDaysHistory,
  };
}

export function computeInvoicesHealth(
  invoices: ClientInvoiceSummary[],
  now: Date = new Date()
): {
  score: number;
  label: "Healthy" | "Moderate" | "Needs Attention";
  collectionRatePct: number;
  onTimeRatePct: number;
  overdueRatioPct: number;
} {
  const active = invoices.filter((inv) => inv.status !== "DRAFT");
  if (active.length === 0) {
    return {
      score: 100,
      label: "Healthy",
      collectionRatePct: 100,
      onTimeRatePct: 100,
      overdueRatioPct: 0,
    };
  }

  const totalInvoiced = active.reduce((s, inv) => s + inv.total, 0);
  const totalCollected = active.reduce((s, inv) => s + inv.amountPaid, 0);
  const collectionRate = totalInvoiced > 0 ? Math.min(1, totalCollected / totalInvoiced) : 1;

  const paid = active.filter((inv) => resolveInvoiceStatus(inv, now) === "PAID" && inv.paidAt);
  const overdue = active.filter((inv) => resolveInvoiceStatus(inv, now) === "OVERDUE");
  const evaluated = paid.length + overdue.length;
  const onTime = paid.filter(
    (inv) => new Date(inv.paidAt!).getTime() <= new Date(inv.dueDate).getTime()
  ).length;
  const onTimeRate = evaluated > 0 ? onTime / evaluated : 1;

  const overdueRatio = overdue.length / active.length;
  const nonOverdueRatio = 1 - overdueRatio;

  const score = Math.min(
    100,
    Math.max(0, Math.round(collectionRate * 50 + onTimeRate * 35 + nonOverdueRatio * 15))
  );

  const label =
    score >= 75 ? "Healthy" : score >= 50 ? "Moderate" : "Needs Attention";

  return {
    score,
    label,
    collectionRatePct: Math.round(collectionRate * 100),
    onTimeRatePct: Math.round(onTimeRate * 100),
    overdueRatioPct: Math.round(overdueRatio * 100),
  };
}
