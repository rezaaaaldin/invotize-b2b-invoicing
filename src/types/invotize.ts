import type { ClientSpeedMetrics } from "@/lib/finance";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  companyName: string;
  bankName: string;
  bankAccount: string;
}

export interface LineItemDTO {
  id?: string;
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
  order: number;
}

export interface ClientWithMetrics {
  id: string;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  industry: string;
  address: string;
  createdAt: string;
  metrics: ClientSpeedMetrics;
}

export interface ClientDetailDTO extends ClientWithMetrics {
  estimates: Array<{
    id: string;
    estimateNumber: string;
    title: string;
    status: string;
    total: number;
    issueDate: string;
    validUntil: string;
    convertedInvoiceId: string | null;
  }>;
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    title: string;
    status: string;
    paymentScheme: string;
    total: number;
    amountPaid: number;
    issueDate: string;
    dueDate: string;
    paidAt: string | null;
  }>;
}

export interface EstimateDTO {
  id: string;
  estimateNumber: string;
  title: string;
  status: "DRAFT" | "SENT" | "ACCEPTED" | "DECLINED";
  issueDate: string;
  validUntil: string;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  notes: string;
  convertedInvoiceId: string | null;
  convertedInvoiceNumber: string | null;
  items: LineItemDTO[];
  client: {
    id: string;
    name: string;
    contactName: string;
    email: string;
    industry: string;
    metrics: ClientSpeedMetrics;
  };
}

export interface EstimatesResponse {
  estimates: EstimateDTO[];
  kpis: {
    inPipeline: { amount: number; count: number };
    readyToInvoice: { amount: number; count: number };
    expiringThisWeek: { amount: number; count: number };
    winRate: { pct: number; accepted: number; declined: number };
  };
}

export interface PaymentMilestoneDTO {
  id: string;
  order: number;
  label: string;
  percentage: number;
  amount: number;
  amountPaid: number;
  dueDate: string;
  status: "PENDING" | "PAID" | "OVERDUE";
  paidAt: string | null;
}

export interface PaymentRecordDTO {
  id: string;
  milestoneId: string | null;
  amount: number;
  paidAt: string;
  method: string;
  referenceNo: string;
  notes: string;
}

export interface InvoiceEventDTO {
  id: string;
  type: string;
  label: string;
  createdAt: string;
}

export interface InvoiceDTO {
  id: string;
  invoiceNumber: string;
  title: string;
  status: "DRAFT" | "SENT" | "VIEWED" | "PARTIALLY_PAID" | "PAID" | "OVERDUE";
  storedStatus: string;
  paymentScheme: "FULL" | "INSTALLMENT";
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  amountPaid: number;
  remainingAmount: number;
  issueDate: string;
  dueDate: string;
  sentAt: string | null;
  viewedAt: string | null;
  paidAt: string | null;
  notes: string;
  client: {
    id: string;
    name: string;
    contactName: string;
    email: string;
    phone: string;
    address: string;
    industry: string;
    metrics: ClientSpeedMetrics;
  };
  items: LineItemDTO[];
  milestones: PaymentMilestoneDTO[];
  payments: PaymentRecordDTO[];
  events: InvoiceEventDTO[];
}

export interface InvoicesResponse {
  invoices: InvoiceDTO[];
  kpis: {
    totalInvoiced: {
      amount: number;
      paidAmount: number;
      pendingAmount: number;
      overdueAmount: number;
    };
    paid: { amount: number; count: number };
    dueIn14Days: { amount: number; count: number };
    avgPayTime: { days: number; trend: number[] };
  };
}

export interface DashboardResponse {
  user: UserProfile;
  range: "3m" | "12m";
  overdueSummary: { count: number; totalRemaining: number };
  heroCollected: number;
  heroCollectedThisMonth: number;
  series: Array<{
    monthKey: string;
    label: string;
    collected: number;
    invoiced: number;
  }>;
  health: {
    score: number;
    label: "Healthy" | "Moderate" | "Needs Attention";
    collectionRatePct: number;
    onTimeRatePct: number;
    overdueRatioPct: number;
  };
  kpis: {
    collectedThisMonth: { amount: number; count: number; spark: number[] };
    awaitingPayment: { amount: number; count: number; partialCount: number };
    overdueExposure: { amount: number; count: number };
    activeEstimates: { amount: number; count: number; readyCount: number };
  };
  recentAttention: Array<{
    id: string;
    invoiceNumber: string;
    clientName: string;
    remaining: number;
    status: string;
    dueDate: string;
  }>;
}

export interface ClientsResponse {
  clients: ClientWithMetrics[];
  summary: {
    totalClients: number;
    avgPayDays: number;
    fastestClient: {
      id: string;
      name: string;
      avgPayDays: number;
      score: number;
      grade: string;
    } | null;
    slowClientsCount: number;
    totalOutstanding: number;
  };
}
