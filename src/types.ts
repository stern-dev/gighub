export type ViewId = 'overview' | 'snippets' | 'platforms' | 'skills' | 'logs';

export type TaskType = 'AI Training' | 'Coding' | 'Data Labeling' | 'Research';

export type PayMode = 'hourly' | 'per-task';

export type PayoutStatus = 'pending' | 'processing' | 'paid';

export type PlatformStatus =
  | 'Active'
  | 'Assessment Pending'
  | 'Waitlisted'
  | 'Applied';

export type SnippetCategory =
  | 'Cover Letters'
  | 'AI Rubrics'
  | 'Code Reviews'
  | 'Client Replies'
  | 'Task Notes';

export type SkillTrack =
  | 'AI Evaluation & Prompting'
  | 'Full-Stack & Python'
  | 'Assessments & Certifications'
  | 'Portfolio & Proposals';

export type SkillPriority = 'High' | 'Medium' | 'Low';

export type ExpenseCategory =
  | 'Internet'
  | 'Power'
  | 'Software & AI'
  | 'Equipment'
  | 'Workspace'
  | 'Fees'
  | 'Other';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Internet',
  'Power',
  'Software & AI',
  'Equipment',
  'Workspace',
  'Fees',
  'Other',
];

export const TASK_TYPES: TaskType[] = [
  'AI Training',
  'Coding',
  'Data Labeling',
  'Research',
];

export const PAYOUT_STATUSES: PayoutStatus[] = ['pending', 'processing', 'paid'];

export const PAYOUT_STATUS_LABEL: Record<PayoutStatus, string> = {
  pending: 'Pending',
  processing: 'Processing',
  paid: 'Paid',
};

export const PLATFORM_STATUSES: PlatformStatus[] = [
  'Active',
  'Assessment Pending',
  'Waitlisted',
  'Applied',
];

export const SNIPPET_CATEGORIES: SnippetCategory[] = [
  'Cover Letters',
  'AI Rubrics',
  'Code Reviews',
  'Client Replies',
  'Task Notes',
];

export const SKILL_TRACKS: SkillTrack[] = [
  'AI Evaluation & Prompting',
  'Full-Stack & Python',
  'Assessments & Certifications',
  'Portfolio & Proposals',
];

export const DEFAULT_PLATFORM_OPTIONS = [
  'DataAnnotation',
  'Mercor',
  'Upwork',
  'Mindrift',
  'Outlier',
  'Alignerr',
  'Custom',
];

export interface FeePreset {
  id: string;
  label: string;
  percent: number;
}

export const FEE_PRESETS: FeePreset[] = [
  { id: 'payoneer', label: 'Payoneer', percent: 2.0 },
  { id: 'mpesa', label: 'M-PESA FX', percent: 3.5 },
  { id: 'paypal', label: 'PayPal', percent: 4.4 },
  { id: 'wise', label: 'Wise', percent: 1.2 },
];

export interface SessionLog {
  id: string;
  platform: string;
  taskType: TaskType;
  payMode: PayMode;
  rateUsd: number;
  taskCount: number;
  activeSeconds: number;
  idleSeconds: number;
  earnedUsd: number;
  fxRateAtLog: number;
  feePercentAtLog: number;
  payoutStatus: PayoutStatus;
  paidAt?: string; // ISO
  note: string;
  startedAt: string; // ISO
  endedAt: string; // ISO
  updatedAt?: string; // ISO
  deletedAt?: string; // ISO tombstone for cross-device delete sync
}

export interface SnippetItem {
  id: string;
  title: string;
  category: SnippetCategory;
  tags: string[];
  content: string;
  pinned?: boolean;
  copyCount: number;
  updatedAt: string; // ISO
  deletedAt?: string;
}

export interface PlatformItem {
  id: string;
  name: string;
  status: PlatformStatus;
  portalUrl: string;
  defaultRateUsd: number;
  payoutSchedule: string;
  feePercent?: number;
  holdDays?: number;
  appliedDate?: string; // YYYY-MM-DD
  followUpDate?: string; // YYYY-MM-DD
  notes: string;
  updatedAt: string; // ISO
  deletedAt?: string;
}

export interface SkillItem {
  id: string;
  title: string;
  track: SkillTrack;
  priority: SkillPriority;
  completed: boolean;
  targetDate?: string;
  resourceUrl?: string;
  notes: string;
  updatedAt?: string; // ISO
  deletedAt?: string;
}

export interface ExpenseItem {
  id: string;
  title: string;
  category: ExpenseCategory;
  amountKes: number;
  date: string; // YYYY-MM-DD
  recurring: boolean;
  note: string;
  updatedAt: string; // ISO
  deletedAt?: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
  dateKey: string; // YYYY-MM-DD
  updatedAt?: string; // ISO
  deletedAt?: string;
}

export type InvoiceCurrency = 'USD' | 'KES' | 'EUR' | 'GBP';

export const INVOICE_CURRENCIES: InvoiceCurrency[] = ['USD', 'KES', 'EUR', 'GBP'];

export const CURRENCY_SYMBOL: Record<InvoiceCurrency, string> = {
  USD: '$',
  KES: 'KES ',
  EUR: '€',
  GBP: '£',
};

export interface ClientProfile {
  id: string;
  name: string;
  email: string;
  platform: string;
  currency: InvoiceCurrency;
  defaultFeePercent: number;
  defaultTaxPercent: number;
  defaultPaymentTermsDays: number;
  paymentDetails: string;
  notes: string;
  updatedAt: string; // ISO
  deletedAt?: string;
}

export type InvoiceStatus = 'draft' | 'sent' | 'paid';

export const INVOICE_STATUSES: InvoiceStatus[] = ['draft', 'sent', 'paid'];

export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  draft: 'Draft',
  sent: 'Sent',
  paid: 'Paid',
};

export interface InvoiceLineItem {
  id: string;
  description: string;
  quantity: number;
  rateUsd: number;
}

export interface SavedInvoice {
  id: string;
  invoiceNumber: string;
  clientName: string;
  platform: string;
  issuedDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  status: InvoiceStatus;
  paidAt?: string;
  sessionIds: string[];
  customLines: InvoiceLineItem[];
  subtotalUsd: number;
  feePercent: number;
  taxPercent: number;
  totalUsd: number;
  fxRateAtIssue: number;
  currency?: InvoiceCurrency;
  fxRatePerUsd?: number; // units of `currency` per 1 USD (1 for USD, e.g. 0.92 for EUR, 129 for KES)
  clientProfileId?: string;
  paymentTermsDays?: number;
  notes: string;
  updatedAt: string; // ISO
  deletedAt?: string;
}

export interface FxRatesCache {
  KES: number;
  EUR: number;
  GBP: number;
}

export interface AppSettings {
  usdToKes: number;
  fxRates?: FxRatesCache;
  fxLastSyncedAt?: string; // ISO
  dailyGoalUsd: number;
  weeklyGoalUsd: number;
  monthlyGoalUsd: number;
  minHourlyRateUsd: number;
  deductFees: boolean;
  feePercent: number;
  feeLabel: string;
  taxReservePercent: number;
  breakReminderMinutes: number;
  idleNudgeMinutes: number;
  soundAlerts: boolean;
  browserNotifications?: boolean;
  invoiceSenderName: string;
  invoiceSenderEmail: string;
  invoicePaymentDetails: string;
  nextInvoiceSeq: number;
  lastRatesByPlatform: Record<string, number>;
}

export interface ActiveTimerState {
  status: 'idle' | 'running' | 'paused';
  platform: string;
  customPlatform: string;
  taskType: TaskType;
  payMode: PayMode;
  rateUsd: number;
  taskCount: number;
  note: string;
  sessionStartedAt: string | null; // ISO of first start
  accumulatedActiveMs: number;
  activeStartedAtMs: number | null; // Date.now() when running
  accumulatedIdleMs: number;
  idleStartedAtMs: number | null; // Date.now() when paused
  pomodoroEnabled?: boolean;
  pomodoroMinutes?: number;
  pomodoroBreakMinutes?: number;
}

export interface GigHubState {
  version: number;
  settings: AppSettings;
  sessions: SessionLog[];
  snippets: SnippetItem[];
  platforms: PlatformItem[];
  skills: SkillItem[];
  expenses: ExpenseItem[];
  checklist: ChecklistItem[];
  invoices: SavedInvoice[];
  clientProfiles: ClientProfile[];
  timer: ActiveTimerState;
}
