import {
  addDays,
  computeClientMetrics,
  computeInvoicesHealth,
  diffDays,
  resolveInvoiceStatus,
  startOfDay,
  type ClientSpeedMetrics,
} from "@/lib/finance";
import { prisma } from "@/lib/prisma";
import type {
  ClientDetailDTO,
  ClientsResponse,
  ClientWithMetrics,
  DashboardResponse,
  EstimateDTO,
  EstimatesResponse,
  InvoiceDTO,
  InvoicesResponse,
  UserProfile,
} from "@/types/invotize";

const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function toMonthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export async function getDashboardData(
  user: UserProfile,
  range: "3m" | "12m" = "12m"
): Promise<DashboardResponse> {
  const [invoices, estimates] = await Promise.all([
    prisma.invoice.findMany({
      where: { userId: user.id },
      include: {
        client: { select: { name: true } },
        milestones: {
          select: { status: true, dueDate: true, amount: true, amountPaid: true },
        },
        payments: { select: { amount: true, paidAt: true } },
      },
    }),
    prisma.estimate.findMany({
      where: { userId: user.id },
      select: { status: true, total: true, convertedInvoiceId: true },
    }),
  ]);

  const now = new Date();
  const buckets12 = Array.from({ length: 12 }, (_, idx) => {
    const offset = 11 - idx;
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    return {
      monthKey: toMonthKey(d),
      label: MONTH_LABELS[d.getMonth()],
      collected: 0,
      invoiced: 0,
      paymentCount: 0,
    };
  });
  const bucketByKey = new Map(buckets12.map((b) => [b.monthKey, b]));

  for (const inv of invoices) {
    if (inv.status !== "DRAFT") {
      const invBucket = bucketByKey.get(toMonthKey(new Date(inv.issueDate)));
      if (invBucket) invBucket.invoiced += Math.round(inv.total);
    }
    for (const payment of inv.payments) {
      const payBucket = bucketByKey.get(toMonthKey(new Date(payment.paidAt)));
      if (payBucket) {
        payBucket.collected += Math.round(payment.amount);
        payBucket.paymentCount += 1;
      }
    }
  }

  const visibleBuckets = range === "3m" ? buckets12.slice(-3) : buckets12;
  const series = visibleBuckets.map(({ monthKey, label, collected, invoiced }) => ({
    monthKey,
    label,
    collected,
    invoiced,
  }));

  const currentBucket = buckets12[buckets12.length - 1];
  const heroCollected = series.reduce((sum, s) => sum + s.collected, 0);

  const evaluated = invoices
    .filter((inv) => inv.status !== "DRAFT")
    .map((inv) => {
      const effectiveStatus = resolveInvoiceStatus(inv, now);
      const remaining = Math.max(0, Math.round(inv.total) - Math.round(inv.amountPaid));
      return { inv, effectiveStatus, remaining };
    });

  const overdueItems = evaluated.filter((item) => item.effectiveStatus === "OVERDUE");
  const overdueTotal = overdueItems.reduce((sum, item) => sum + item.remaining, 0);

  const awaitingItems = evaluated.filter(
    (item) => item.effectiveStatus !== "PAID" && item.effectiveStatus !== "OVERDUE"
  );
  const awaitingTotal = awaitingItems.reduce((sum, item) => sum + item.remaining, 0);
  const partialCount = awaitingItems.filter(
    (item) => item.effectiveStatus === "PARTIALLY_PAID"
  ).length;

  const readyEstimates = estimates.filter(
    (e) => e.status === "ACCEPTED" && !e.convertedInvoiceId
  );
  const activeEstimatesList = estimates.filter(
    (e) =>
      e.status === "DRAFT" ||
      e.status === "SENT" ||
      (e.status === "ACCEPTED" && !e.convertedInvoiceId)
  );

  const recentAttention = evaluated
    .filter((item) => item.effectiveStatus !== "PAID" && item.remaining > 0)
    .sort((a, b) => {
      const aOverdue = a.effectiveStatus === "OVERDUE" ? 0 : 1;
      const bOverdue = b.effectiveStatus === "OVERDUE" ? 0 : 1;
      if (aOverdue !== bOverdue) return aOverdue - bOverdue;
      return new Date(a.inv.dueDate).getTime() - new Date(b.inv.dueDate).getTime();
    })
    .slice(0, 4)
    .map(({ inv, effectiveStatus, remaining }) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      clientName: inv.client.name,
      remaining,
      status: effectiveStatus,
      dueDate: inv.dueDate.toISOString(),
    }));

  return {
    user,
    range,
    overdueSummary: { count: overdueItems.length, totalRemaining: overdueTotal },
    heroCollected,
    heroCollectedThisMonth: currentBucket.collected,
    series,
    health: computeInvoicesHealth(invoices, now),
    kpis: {
      collectedThisMonth: {
        amount: currentBucket.collected,
        count: currentBucket.paymentCount,
        spark: buckets12.slice(-6).map((b) => b.collected),
      },
      awaitingPayment: {
        amount: awaitingTotal,
        count: awaitingItems.length,
        partialCount,
      },
      overdueExposure: {
        amount: overdueTotal,
        count: overdueItems.length,
      },
      activeEstimates: {
        amount: activeEstimatesList.reduce((sum, e) => sum + Math.round(e.total), 0),
        count: activeEstimatesList.length,
        readyCount: readyEstimates.length,
      },
    },
    recentAttention,
  };
}

/**
 * Optimized flat query: fetches estimates + user's invoice summary in 2 parallel queries
 * instead of repeating nested client.invoices inside every estimate row.
 */
export async function getEstimatesData(userId: string): Promise<EstimatesResponse> {
  const [records, allUserInvoices] = await Promise.all([
    prisma.estimate.findMany({
      where: { userId },
      orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
      include: {
        items: { orderBy: { order: "asc" } },
        convertedInvoice: { select: { invoiceNumber: true } },
        client: {
          select: {
            id: true,
            name: true,
            contactName: true,
            email: true,
            industry: true,
          },
        },
      },
    }),
    prisma.invoice.findMany({
      where: { userId },
      select: {
        clientId: true,
        status: true,
        paymentScheme: true,
        total: true,
        amountPaid: true,
        issueDate: true,
        dueDate: true,
        sentAt: true,
        paidAt: true,
        milestones: {
          select: { status: true, dueDate: true, amount: true, amountPaid: true },
        },
      },
    }),
  ]);

  const now = new Date();
  const invoicesByClient = new Map<string, typeof allUserInvoices>();
  for (const inv of allUserInvoices) {
    const list = invoicesByClient.get(inv.clientId);
    if (list) list.push(inv);
    else invoicesByClient.set(inv.clientId, [inv]);
  }

  const metricsCache = new Map<string, ClientSpeedMetrics>();
  const getMetrics = (clientId: string) => {
    const cached = metricsCache.get(clientId);
    if (cached) return cached;
    const computed = computeClientMetrics(invoicesByClient.get(clientId) ?? [], now);
    metricsCache.set(clientId, computed);
    return computed;
  };

  const estimates: EstimateDTO[] = records.map((est) => ({
    id: est.id,
    estimateNumber: est.estimateNumber,
    title: est.title,
    status: est.status as EstimateDTO["status"],
    issueDate: est.issueDate.toISOString(),
    validUntil: est.validUntil.toISOString(),
    subtotal: Math.round(est.subtotal),
    taxRate: est.taxRate,
    taxAmount: Math.round(est.taxAmount),
    total: Math.round(est.total),
    notes: est.notes,
    convertedInvoiceId: est.convertedInvoiceId,
    convertedInvoiceNumber: est.convertedInvoice?.invoiceNumber ?? null,
    items: est.items.map((it) => ({
      id: it.id,
      description: it.description,
      quantity: it.quantity,
      unitPrice: Math.round(it.unitPrice),
      total: Math.round(it.total),
      order: it.order,
    })),
    client: {
      ...est.client,
      metrics: getMetrics(est.client.id),
    },
  }));

  const todayStart = startOfDay(now);
  const weekEnd = addDays(todayStart, 7);
  weekEnd.setHours(23, 59, 59, 999);

  const pipeline = estimates.filter(
    (e) =>
      e.status === "DRAFT" ||
      e.status === "SENT" ||
      (e.status === "ACCEPTED" && !e.convertedInvoiceId)
  );
  const ready = estimates.filter(
    (e) => e.status === "ACCEPTED" && !e.convertedInvoiceId
  );
  const expiring = estimates.filter((e) => {
    if (e.status !== "DRAFT" && e.status !== "SENT") return false;
    const valid = new Date(e.validUntil);
    return valid >= todayStart && valid <= weekEnd;
  });
  const acceptedCount = estimates.filter((e) => e.status === "ACCEPTED").length;
  const declinedCount = estimates.filter((e) => e.status === "DECLINED").length;
  const decided = acceptedCount + declinedCount;

  return {
    estimates,
    kpis: {
      inPipeline: {
        amount: pipeline.reduce((s, e) => s + e.total, 0),
        count: pipeline.length,
      },
      readyToInvoice: {
        amount: ready.reduce((s, e) => s + e.total, 0),
        count: ready.length,
      },
      expiringThisWeek: {
        amount: expiring.reduce((s, e) => s + e.total, 0),
        count: expiring.length,
      },
      winRate: {
        pct: decided > 0 ? Math.round((acceptedCount / decided) * 100) : 0,
        accepted: acceptedCount,
        declined: declinedCount,
      },
    },
  };
}

export async function getInvoicesData(userId: string): Promise<InvoicesResponse> {
  const records = await prisma.invoice.findMany({
    where: { userId },
    orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
    include: {
      client: true,
      items: { orderBy: { order: "asc" } },
      milestones: { orderBy: { order: "asc" } },
      payments: { orderBy: { paidAt: "desc" } },
      events: { orderBy: { createdAt: "asc" } },
    },
  });

  const now = new Date();
  const todayStart = startOfDay(now);

  const invoicesByClient = new Map<string, typeof records>();
  for (const inv of records) {
    const list = invoicesByClient.get(inv.clientId);
    if (list) list.push(inv);
    else invoicesByClient.set(inv.clientId, [inv]);
  }

  const metricsByClient = new Map<string, ClientSpeedMetrics>();
  for (const [clientId, clientInvoices] of invoicesByClient.entries()) {
    metricsByClient.set(clientId, computeClientMetrics(clientInvoices, now));
  }

  const invoices: InvoiceDTO[] = records.map((inv) => {
    const status = resolveInvoiceStatus(inv, now) as InvoiceDTO["status"];
    const total = Math.round(inv.total);
    const amountPaid = Math.round(inv.amountPaid);
    return {
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      title: inv.title,
      status,
      storedStatus: inv.status,
      paymentScheme: inv.paymentScheme as InvoiceDTO["paymentScheme"],
      subtotal: Math.round(inv.subtotal),
      taxRate: inv.taxRate,
      taxAmount: Math.round(inv.taxAmount),
      total,
      amountPaid,
      remainingAmount: Math.max(0, total - amountPaid),
      issueDate: inv.issueDate.toISOString(),
      dueDate: inv.dueDate.toISOString(),
      sentAt: inv.sentAt ? inv.sentAt.toISOString() : null,
      viewedAt: inv.viewedAt ? inv.viewedAt.toISOString() : null,
      paidAt: inv.paidAt ? inv.paidAt.toISOString() : null,
      notes: inv.notes,
      client: {
        id: inv.client.id,
        name: inv.client.name,
        contactName: inv.client.contactName,
        email: inv.client.email,
        phone: inv.client.phone,
        address: inv.client.address,
        industry: inv.client.industry,
        metrics: metricsByClient.get(inv.clientId)!,
      },
      items: inv.items.map((it) => ({
        id: it.id,
        description: it.description,
        quantity: it.quantity,
        unitPrice: Math.round(it.unitPrice),
        total: Math.round(it.total),
        order: it.order,
      })),
      milestones: inv.milestones.map((m) => {
        const isPaid = m.status === "PAID" || m.amountPaid >= m.amount;
        const mStatus = isPaid
          ? "PAID"
          : new Date(m.dueDate) < todayStart
            ? "OVERDUE"
            : "PENDING";
        return {
          id: m.id,
          order: m.order,
          label: m.label,
          percentage: m.percentage,
          amount: Math.round(m.amount),
          amountPaid: Math.round(m.amountPaid),
          dueDate: m.dueDate.toISOString(),
          status: mStatus,
          paidAt: m.paidAt ? m.paidAt.toISOString() : null,
        };
      }),
      payments: inv.payments.map((p) => ({
        id: p.id,
        milestoneId: p.milestoneId,
        amount: Math.round(p.amount),
        paidAt: p.paidAt.toISOString(),
        method: p.method,
        referenceNo: p.referenceNo,
        notes: p.notes,
      })),
      events: inv.events.map((ev) => ({
        id: ev.id,
        type: ev.type,
        label: ev.label,
        createdAt: ev.createdAt.toISOString(),
      })),
    };
  });

  const active = invoices.filter((inv) => inv.storedStatus !== "DRAFT");
  const totalAmount = active.reduce((s, inv) => s + inv.total, 0);
  const paidAmount = active.reduce((s, inv) => s + inv.amountPaid, 0);
  const overdueAmount = active
    .filter((inv) => inv.status === "OVERDUE")
    .reduce((s, inv) => s + inv.remainingAmount, 0);
  const pendingAmount = active
    .filter((inv) => inv.status !== "OVERDUE" && inv.status !== "PAID")
    .reduce((s, inv) => s + inv.remainingAmount, 0);

  const paidInvoices = active.filter((inv) => inv.status === "PAID");

  const fourteenDaysEnd = addDays(todayStart, 14);
  fourteenDaysEnd.setHours(23, 59, 59, 999);
  const dueSoon = active.filter((inv) => {
    if (inv.status === "PAID") return false;
    const due = new Date(inv.dueDate);
    return due >= todayStart && due <= fourteenDaysEnd;
  });

  const settledDurations = paidInvoices
    .filter((inv) => inv.paidAt)
    .sort((a, b) => new Date(a.paidAt!).getTime() - new Date(b.paidAt!).getTime())
    .map((inv) => diffDays(inv.sentAt || inv.issueDate, inv.paidAt!));

  const avgDays =
    settledDurations.length > 0
      ? Math.round(
          settledDurations.reduce((s, d) => s + d, 0) / settledDurations.length
        )
      : 0;

  return {
    invoices,
    kpis: {
      totalInvoiced: {
        amount: totalAmount,
        paidAmount,
        pendingAmount,
        overdueAmount,
      },
      paid: {
        amount: paidAmount,
        count: paidInvoices.length,
      },
      dueIn14Days: {
        amount: dueSoon.reduce((s, inv) => s + inv.remainingAmount, 0),
        count: dueSoon.length,
      },
      avgPayTime: {
        days: avgDays,
        trend: settledDurations.slice(-8),
      },
    },
  };
}

export async function getClientsData(userId: string): Promise<ClientsResponse> {
  const records = await prisma.client.findMany({
    where: { userId },
    include: {
      invoices: {
        select: {
          status: true,
          paymentScheme: true,
          total: true,
          amountPaid: true,
          issueDate: true,
          dueDate: true,
          sentAt: true,
          paidAt: true,
          milestones: {
            select: { status: true, dueDate: true, amount: true, amountPaid: true },
          },
        },
      },
    },
  });

  const now = new Date();
  const clients: ClientWithMetrics[] = records
    .map((c) => ({
      id: c.id,
      name: c.name,
      contactName: c.contactName,
      email: c.email,
      phone: c.phone,
      industry: c.industry,
      address: c.address,
      createdAt: c.createdAt.toISOString(),
      metrics: computeClientMetrics(c.invoices, now),
    }))
    .sort(
      (a, b) =>
        (b.metrics.score ?? -1) - (a.metrics.score ?? -1) ||
        a.name.localeCompare(b.name)
    );

  const rated = clients.filter(
    (c) => c.metrics.score !== null && c.metrics.avgPayDays !== null
  );
  const avgPayDays =
    rated.length > 0
      ? Math.round(
          rated.reduce((sum, c) => sum + (c.metrics.avgPayDays ?? 0), 0) /
            rated.length
        )
      : 0;

  const fastest =
    rated.length > 0
      ? [...rated].sort(
          (a, b) =>
            (a.metrics.avgPayDays ?? Number.MAX_SAFE_INTEGER) -
              (b.metrics.avgPayDays ?? Number.MAX_SAFE_INTEGER) ||
            (b.metrics.score ?? 0) - (a.metrics.score ?? 0)
        )[0]
      : null;

  return {
    clients,
    summary: {
      totalClients: clients.length,
      avgPayDays,
      fastestClient: fastest
        ? {
            id: fastest.id,
            name: fastest.name,
            avgPayDays: fastest.metrics.avgPayDays!,
            score: fastest.metrics.score!,
            grade: fastest.metrics.grade,
          }
        : null,
      slowClientsCount: clients.filter(
        (c) => c.metrics.grade === "C" || c.metrics.grade === "D"
      ).length,
      totalOutstanding: clients.reduce(
        (sum, c) => sum + c.metrics.outstandingBalance,
        0
      ),
    },
  };
}

export async function getClientDetailData(
  userId: string,
  clientId: string
): Promise<ClientDetailDTO | null> {
  const client = await prisma.client.findFirst({
    where: { id: clientId, userId },
    include: {
      estimates: {
        orderBy: { issueDate: "desc" },
        select: {
          id: true,
          estimateNumber: true,
          title: true,
          status: true,
          total: true,
          issueDate: true,
          validUntil: true,
          convertedInvoiceId: true,
        },
      },
      invoices: {
        orderBy: { issueDate: "desc" },
        include: {
          milestones: {
            select: { status: true, dueDate: true, amount: true, amountPaid: true },
          },
        },
      },
    },
  });

  if (!client) return null;

  const now = new Date();
  return {
    id: client.id,
    name: client.name,
    contactName: client.contactName,
    email: client.email,
    phone: client.phone,
    industry: client.industry,
    address: client.address,
    createdAt: client.createdAt.toISOString(),
    metrics: computeClientMetrics(client.invoices, now),
    estimates: client.estimates.map((e) => ({
      id: e.id,
      estimateNumber: e.estimateNumber,
      title: e.title,
      status: e.status,
      total: Math.round(e.total),
      issueDate: e.issueDate.toISOString(),
      validUntil: e.validUntil.toISOString(),
      convertedInvoiceId: e.convertedInvoiceId,
    })),
    invoices: client.invoices.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      title: inv.title,
      status: resolveInvoiceStatus(inv, now),
      paymentScheme: inv.paymentScheme,
      total: Math.round(inv.total),
      amountPaid: Math.round(inv.amountPaid),
      issueDate: inv.issueDate.toISOString(),
      dueDate: inv.dueDate.toISOString(),
      paidAt: inv.paidAt ? inv.paidAt.toISOString() : null,
    })),
  };
}
