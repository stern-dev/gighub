import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { signInWithPopup, signOut } from 'firebase/auth';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import type {
  AppSettings,
  ChecklistItem,
  ClientProfile,
  ExpenseItem,
  GigHubState,
  InvoiceCurrency,
  InvoiceLineItem,
  PlatformItem,
  SavedInvoice,
  SessionLog,
  SkillItem,
  SnippetItem,
} from '../types';

export async function signInWithGoogle() {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFromCloud() {
  await signOut(auth);
}

// Strict payload builders synced to firebase-blueprint.json & firestore.rules
function clampStr(val: string | undefined, max: number): string {
  return String(val ?? '').slice(0, max);
}

function clampNum(val: number | undefined, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function safeDocId(id: string): string {
  const cleaned = id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `id_${Date.now()}`;
}

function timestampToIso(val: unknown): string {
  if (
    val &&
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && !Number.isNaN(Date.parse(val))) {
    return val;
  }
  return new Date(0).toISOString();
}

function isNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: string }).code;
  const msg = String((err as { message?: string }).message ?? '');
  return code === 'not-found' || msg.includes('No document to update');
}

function buildSettingsPayload(uid: string, settings: AppSettings) {
  const base: Record<string, unknown> = {
    ownerId: uid,
    usdToKes: clampNum(settings.usdToKes, 0.01, 10000, 129),
    dailyGoalUsd: clampNum(settings.dailyGoalUsd, 0, 1000000, 60),
    weeklyGoalUsd: clampNum(settings.weeklyGoalUsd, 0, 10000000, 300),
    monthlyGoalUsd: clampNum(settings.monthlyGoalUsd, 0, 10000000, 1200),
    minHourlyRateUsd: clampNum(settings.minHourlyRateUsd, 0, 10000, 15),
    deductFees: Boolean(settings.deductFees),
    feePercent: clampNum(settings.feePercent, 0, 99, 3.5),
    feeLabel: clampStr(settings.feeLabel || 'Custom', 40),
    taxReservePercent: clampNum(settings.taxReservePercent, 0, 80, 5),
    breakReminderMinutes: clampNum(settings.breakReminderMinutes, 0, 480, 50),
    idleNudgeMinutes: clampNum(settings.idleNudgeMinutes, 0, 240, 5),
    soundAlerts: Boolean(settings.soundAlerts),
    invoiceSenderName: clampStr(settings.invoiceSenderName, 120),
    invoiceSenderEmail: clampStr(settings.invoiceSenderEmail, 160),
    invoicePaymentDetails: clampStr(settings.invoicePaymentDetails, 600),
    nextInvoiceSeq: Math.round(clampNum(settings.nextInvoiceSeq, 1, 9999999, 1001)),
    updatedAt: serverTimestamp(),
  };
  if (settings.fxLastSyncedAt) {
    base.fxLastSyncedAt = clampStr(settings.fxLastSyncedAt, 64);
  }
  return base;
}

function applyTombstone(
  payload: Record<string, unknown>,
  deletedAt: string | undefined,
  includeCreatedAt: boolean
) {
  if (deletedAt) {
    payload.deletedAt = clampStr(deletedAt, 64);
  } else if (!includeCreatedAt) {
    payload.deletedAt = deleteField();
  }
}

function buildSessionPayload(uid: string, s: SessionLog, includeCreatedAt: boolean) {
  const payload: Record<string, unknown> = {
    ownerId: uid,
    platform: clampStr(s.platform || 'Custom', 80),
    taskType: s.taskType,
    payMode: s.payMode,
    rateUsd: clampNum(s.rateUsd, 0, 10000, 0),
    taskCount: Math.round(clampNum(s.taskCount, 1, 100000, 1)),
    activeSeconds: Math.round(clampNum(s.activeSeconds, 0, 604800, 0)),
    idleSeconds: Math.round(clampNum(s.idleSeconds, 0, 604800, 0)),
    earnedUsd: clampNum(s.earnedUsd, 0, 1000000, 0),
    fxRateAtLog: clampNum(s.fxRateAtLog, 0.01, 10000, 129),
    feePercentAtLog: clampNum(s.feePercentAtLog, 0, 99, 3.5),
    payoutStatus: s.payoutStatus || 'pending',
    note: clampStr(s.note, 400),
    startedAt: clampStr(s.startedAt, 64),
    endedAt: clampStr(s.endedAt, 64),
    updatedAt: serverTimestamp(),
  };
  if (s.paidAt) payload.paidAt = clampStr(s.paidAt, 64);
  else if (!includeCreatedAt) payload.paidAt = deleteField();
  applyTombstone(payload, s.deletedAt, includeCreatedAt);
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function buildSnippetPayload(uid: string, sn: SnippetItem, includeCreatedAt: boolean) {
  const cleanTags = (sn.tags || [])
    .map((t) => clampStr(t.trim().toLowerCase(), 40))
    .filter(Boolean)
    .slice(0, 12);
  const payload: Record<string, unknown> = {
    ownerId: uid,
    title: clampStr(sn.title || 'Untitled', 140),
    category: sn.category,
    tags: cleanTags,
    content: clampStr(sn.content || ' ', 8000),
    pinned: Boolean(sn.pinned),
    copyCount: Math.round(clampNum(sn.copyCount, 0, 10000000, 0)),
    updatedAt: serverTimestamp(),
  };
  applyTombstone(payload, sn.deletedAt, includeCreatedAt);
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function buildPlatformPayload(uid: string, p: PlatformItem, includeCreatedAt: boolean) {
  const payload: Record<string, unknown> = {
    ownerId: uid,
    name: clampStr(p.name || 'Platform', 80),
    status: p.status,
    portalUrl: clampStr(p.portalUrl, 400),
    defaultRateUsd: clampNum(p.defaultRateUsd, 0, 10000, 0),
    payoutSchedule: clampStr(p.payoutSchedule, 160),
    notes: clampStr(p.notes, 500),
    updatedAt: serverTimestamp(),
  };
  if (typeof p.feePercent === 'number' && Number.isFinite(p.feePercent)) {
    payload.feePercent = clampNum(p.feePercent, 0, 99, 0);
  }
  if (typeof p.holdDays === 'number' && Number.isFinite(p.holdDays)) {
    payload.holdDays = Math.round(clampNum(p.holdDays, 0, 365, 0));
  }
  if (p.appliedDate) payload.appliedDate = clampStr(p.appliedDate, 32);
  else if (!includeCreatedAt) payload.appliedDate = deleteField();
  if (p.followUpDate) payload.followUpDate = clampStr(p.followUpDate, 32);
  else if (!includeCreatedAt) payload.followUpDate = deleteField();
  applyTombstone(payload, p.deletedAt, includeCreatedAt);
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function buildSkillPayload(uid: string, sk: SkillItem, includeCreatedAt: boolean) {
  const payload: Record<string, unknown> = {
    ownerId: uid,
    title: clampStr(sk.title || 'Milestone', 180),
    track: sk.track,
    priority: sk.priority,
    completed: Boolean(sk.completed),
    notes: clampStr(sk.notes, 500),
    updatedAt: serverTimestamp(),
  };
  if (sk.targetDate) payload.targetDate = clampStr(sk.targetDate, 32);
  else if (!includeCreatedAt) payload.targetDate = deleteField();
  if (sk.resourceUrl) payload.resourceUrl = clampStr(sk.resourceUrl, 400);
  else if (!includeCreatedAt) payload.resourceUrl = deleteField();
  applyTombstone(payload, sk.deletedAt, includeCreatedAt);
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function buildExpensePayload(uid: string, e: ExpenseItem, includeCreatedAt: boolean) {
  const payload: Record<string, unknown> = {
    ownerId: uid,
    title: clampStr(e.title || 'Expense', 140),
    category: e.category,
    amountKes: clampNum(e.amountKes, 0, 100000000, 0),
    date: clampStr(e.date || new Date().toISOString().slice(0, 10), 32),
    recurring: Boolean(e.recurring),
    note: clampStr(e.note, 400),
    updatedAt: serverTimestamp(),
  };
  applyTombstone(payload, e.deletedAt, includeCreatedAt);
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function buildChecklistPayload(uid: string, c: ChecklistItem, includeCreatedAt: boolean) {
  const payload: Record<string, unknown> = {
    ownerId: uid,
    text: clampStr(c.text || 'Task', 200),
    done: Boolean(c.done),
    dateKey: clampStr(c.dateKey || new Date().toISOString().slice(0, 10), 32),
    updatedAt: serverTimestamp(),
  };
  applyTombstone(payload, c.deletedAt, includeCreatedAt);
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function buildInvoicePayload(uid: string, inv: SavedInvoice, includeCreatedAt: boolean) {
  const cleanSessionIds = (inv.sessionIds || []).map((id) => clampStr(id, 128)).slice(0, 200);
  const cleanCustomLines: InvoiceLineItem[] = (inv.customLines || [])
    .slice(0, 50)
    .map((line) => ({
      id: clampStr(line.id, 64),
      description: clampStr(line.description, 160),
      quantity: clampNum(line.quantity, 0, 100000, 1),
      rateUsd: clampNum(line.rateUsd, 0, 1000000, 0),
    }));
  const payload: Record<string, unknown> = {
    ownerId: uid,
    invoiceNumber: clampStr(inv.invoiceNumber || 'GH-1001', 40),
    clientName: clampStr(inv.clientName || 'Client', 140),
    platform: clampStr(inv.platform || 'All', 80),
    issuedDate: clampStr(inv.issuedDate || new Date().toISOString().slice(0, 10), 32),
    dueDate: clampStr(inv.dueDate || new Date().toISOString().slice(0, 10), 32),
    status: inv.status || 'draft',
    sessionIds: cleanSessionIds,
    customLines: cleanCustomLines,
    subtotalUsd: clampNum(inv.subtotalUsd, 0, 10000000, 0),
    feePercent: clampNum(inv.feePercent, 0, 99, 0),
    taxPercent: clampNum(inv.taxPercent, 0, 80, 0),
    totalUsd: clampNum(inv.totalUsd, 0, 10000000, 0),
    fxRateAtIssue: clampNum(inv.fxRateAtIssue, 0.01, 10000, 129),
    currency:
      inv.currency === 'KES' || inv.currency === 'EUR' || inv.currency === 'GBP'
        ? inv.currency
        : 'USD',
    fxRatePerUsd: clampNum(inv.fxRatePerUsd, 0.0001, 100000, 1),
    notes: clampStr(inv.notes, 600),
    updatedAt: serverTimestamp(),
  };
  if (inv.clientProfileId) payload.clientProfileId = clampStr(inv.clientProfileId, 128);
  else if (!includeCreatedAt) payload.clientProfileId = deleteField();
  if (typeof inv.paymentTermsDays === 'number' && Number.isFinite(inv.paymentTermsDays)) {
    payload.paymentTermsDays = Math.round(clampNum(inv.paymentTermsDays, 0, 365, 14));
  }
  if (inv.paidAt) payload.paidAt = clampStr(inv.paidAt, 64);
  else if (!includeCreatedAt) payload.paidAt = deleteField();
  applyTombstone(payload, inv.deletedAt, includeCreatedAt);
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function buildClientProfilePayload(
  uid: string,
  cp: ClientProfile,
  includeCreatedAt: boolean
) {
  const currency: InvoiceCurrency =
    cp.currency === 'KES' || cp.currency === 'EUR' || cp.currency === 'GBP'
      ? cp.currency
      : 'USD';
  const payload: Record<string, unknown> = {
    ownerId: uid,
    name: clampStr(cp.name || 'Client', 140),
    email: clampStr(cp.email, 160),
    platform: clampStr(cp.platform, 80),
    currency,
    defaultFeePercent: clampNum(cp.defaultFeePercent, 0, 99, 0),
    defaultTaxPercent: clampNum(cp.defaultTaxPercent, 0, 80, 0),
    defaultPaymentTermsDays: Math.round(clampNum(cp.defaultPaymentTermsDays, 0, 365, 14)),
    paymentDetails: clampStr(cp.paymentDetails, 600),
    notes: clampStr(cp.notes, 500),
    updatedAt: serverTimestamp(),
  };
  applyTombstone(payload, cp.deletedAt, includeCreatedAt);
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

// Doc deserializers
function mapSessionDoc(d: QueryDocumentSnapshot<DocumentData>): SessionLog {
  const x = d.data();
  return {
    id: d.id,
    platform: String(x.platform ?? 'Custom'),
    taskType: x.taskType,
    payMode: x.payMode,
    rateUsd: Number(x.rateUsd ?? 0),
    taskCount: Number(x.taskCount ?? 1),
    activeSeconds: Number(x.activeSeconds ?? 0),
    idleSeconds: Number(x.idleSeconds ?? 0),
    earnedUsd: Number(x.earnedUsd ?? 0),
    fxRateAtLog: Number(x.fxRateAtLog ?? 129),
    feePercentAtLog: Number(x.feePercentAtLog ?? 3.5),
    payoutStatus: x.payoutStatus ?? 'pending',
    ...(x.paidAt ? { paidAt: String(x.paidAt) } : {}),
    ...(x.deletedAt ? { deletedAt: String(x.deletedAt) } : {}),
    note: String(x.note ?? ''),
    startedAt: String(x.startedAt ?? new Date().toISOString()),
    endedAt: String(x.endedAt ?? new Date().toISOString()),
    updatedAt: timestampToIso(x.updatedAt),
  };
}

function mapSnippetDoc(d: QueryDocumentSnapshot<DocumentData>): SnippetItem {
  const x = d.data();
  return {
    id: d.id,
    title: String(x.title ?? ''),
    category: x.category,
    tags: Array.isArray(x.tags) ? x.tags.map(String) : [],
    content: String(x.content ?? ''),
    pinned: Boolean(x.pinned),
    copyCount: Number(x.copyCount ?? 0),
    ...(x.deletedAt ? { deletedAt: String(x.deletedAt) } : {}),
    updatedAt: timestampToIso(x.updatedAt),
  };
}

function mapPlatformDoc(d: QueryDocumentSnapshot<DocumentData>): PlatformItem {
  const x = d.data();
  return {
    id: d.id,
    name: String(x.name ?? ''),
    status: x.status,
    portalUrl: String(x.portalUrl ?? ''),
    defaultRateUsd: Number(x.defaultRateUsd ?? 0),
    payoutSchedule: String(x.payoutSchedule ?? ''),
    ...(typeof x.feePercent === 'number' ? { feePercent: x.feePercent } : {}),
    ...(typeof x.holdDays === 'number' ? { holdDays: x.holdDays } : {}),
    ...(typeof x.appliedDate === 'string' && x.appliedDate ? { appliedDate: x.appliedDate } : {}),
    ...(typeof x.followUpDate === 'string' && x.followUpDate ? { followUpDate: x.followUpDate } : {}),
    notes: String(x.notes ?? ''),
    ...(x.deletedAt ? { deletedAt: String(x.deletedAt) } : {}),
    updatedAt: timestampToIso(x.updatedAt),
  };
}

function mapSkillDoc(d: QueryDocumentSnapshot<DocumentData>): SkillItem {
  const x = d.data();
  return {
    id: d.id,
    title: String(x.title ?? ''),
    track: x.track,
    priority: x.priority,
    completed: Boolean(x.completed),
    ...(x.targetDate ? { targetDate: String(x.targetDate) } : {}),
    ...(x.resourceUrl ? { resourceUrl: String(x.resourceUrl) } : {}),
    notes: String(x.notes ?? ''),
    ...(x.deletedAt ? { deletedAt: String(x.deletedAt) } : {}),
    updatedAt: timestampToIso(x.updatedAt),
  };
}

function mapExpenseDoc(d: QueryDocumentSnapshot<DocumentData>): ExpenseItem {
  const x = d.data();
  return {
    id: d.id,
    title: String(x.title ?? ''),
    category: x.category,
    amountKes: Number(x.amountKes ?? 0),
    date: String(x.date ?? new Date().toISOString().slice(0, 10)),
    recurring: Boolean(x.recurring),
    note: String(x.note ?? ''),
    ...(x.deletedAt ? { deletedAt: String(x.deletedAt) } : {}),
    updatedAt: timestampToIso(x.updatedAt),
  };
}

function mapChecklistDoc(d: QueryDocumentSnapshot<DocumentData>): ChecklistItem {
  const x = d.data();
  return {
    id: d.id,
    text: String(x.text ?? ''),
    done: Boolean(x.done),
    dateKey: String(x.dateKey ?? new Date().toISOString().slice(0, 10)),
    ...(x.deletedAt ? { deletedAt: String(x.deletedAt) } : {}),
    updatedAt: timestampToIso(x.updatedAt),
  };
}

function mapInvoiceDoc(d: QueryDocumentSnapshot<DocumentData>): SavedInvoice {
  const x = d.data();
  return {
    id: d.id,
    invoiceNumber: String(x.invoiceNumber ?? 'GH-1001'),
    clientName: String(x.clientName ?? 'Client'),
    platform: String(x.platform ?? 'All'),
    issuedDate: String(x.issuedDate ?? new Date().toISOString().slice(0, 10)),
    dueDate: String(x.dueDate ?? new Date().toISOString().slice(0, 10)),
    status: x.status === 'paid' || x.status === 'sent' ? x.status : 'draft',
    ...(x.paidAt ? { paidAt: String(x.paidAt) } : {}),
    sessionIds: Array.isArray(x.sessionIds) ? x.sessionIds.map(String) : [],
    customLines: Array.isArray(x.customLines) ? (x.customLines as InvoiceLineItem[]) : [],
    subtotalUsd: Number(x.subtotalUsd ?? 0),
    feePercent: Number(x.feePercent ?? 0),
    taxPercent: Number(x.taxPercent ?? 0),
    totalUsd: Number(x.totalUsd ?? 0),
    fxRateAtIssue: Number(x.fxRateAtIssue ?? 129),
    ...(x.currency === 'USD' ||
    x.currency === 'KES' ||
    x.currency === 'EUR' ||
    x.currency === 'GBP'
      ? { currency: x.currency }
      : {}),
    ...(typeof x.fxRatePerUsd === 'number' ? { fxRatePerUsd: x.fxRatePerUsd } : {}),
    ...(typeof x.clientProfileId === 'string' && x.clientProfileId
      ? { clientProfileId: x.clientProfileId }
      : {}),
    ...(typeof x.paymentTermsDays === 'number'
      ? { paymentTermsDays: x.paymentTermsDays }
      : {}),
    notes: String(x.notes ?? ''),
    ...(x.deletedAt ? { deletedAt: String(x.deletedAt) } : {}),
    updatedAt: timestampToIso(x.updatedAt),
  };
}

function mapClientProfileDoc(d: QueryDocumentSnapshot<DocumentData>): ClientProfile {
  const x = d.data();
  const currency: InvoiceCurrency =
    x.currency === 'KES' || x.currency === 'EUR' || x.currency === 'GBP'
      ? x.currency
      : 'USD';
  return {
    id: d.id,
    name: String(x.name ?? 'Client'),
    email: String(x.email ?? ''),
    platform: String(x.platform ?? ''),
    currency,
    defaultFeePercent: Number(x.defaultFeePercent ?? 0),
    defaultTaxPercent: Number(x.defaultTaxPercent ?? 0),
    defaultPaymentTermsDays: Number(x.defaultPaymentTermsDays ?? 14),
    paymentDetails: String(x.paymentDetails ?? ''),
    notes: String(x.notes ?? ''),
    ...(x.deletedAt ? { deletedAt: String(x.deletedAt) } : {}),
    updatedAt: timestampToIso(x.updatedAt),
  };
}

export interface CloudWorkspaceSnapshot {
  hasRemoteData: boolean;
  settings: Partial<AppSettings> | null;
  sessions: SessionLog[];
  snippets: SnippetItem[];
  platforms: PlatformItem[];
  skills: SkillItem[];
  expenses: ExpenseItem[];
  checklist: ChecklistItem[];
  invoices: SavedInvoice[];
  clientProfiles: ClientProfile[];
}

export async function pullCloudWorkspace(uid: string): Promise<CloudWorkspaceSnapshot> {
  const basePath = `users/${uid}`;
  try {
    const [
      settingsSnap,
      sessionsSnap,
      snippetsSnap,
      platformsSnap,
      skillsSnap,
      expensesSnap,
      checklistSnap,
      invoicesSnap,
      clientProfilesSnap,
    ] = await Promise.all([
      getDoc(doc(db, `${basePath}/settings`, 'main')),
      getDocs(query(collection(db, `${basePath}/sessions`), where('ownerId', '==', uid))),
      getDocs(query(collection(db, `${basePath}/snippets`), where('ownerId', '==', uid))),
      getDocs(query(collection(db, `${basePath}/platforms`), where('ownerId', '==', uid))),
      getDocs(query(collection(db, `${basePath}/skills`), where('ownerId', '==', uid))),
      getDocs(query(collection(db, `${basePath}/expenses`), where('ownerId', '==', uid))),
      getDocs(query(collection(db, `${basePath}/checklist`), where('ownerId', '==', uid))),
      getDocs(query(collection(db, `${basePath}/invoices`), where('ownerId', '==', uid))),
      getDocs(query(collection(db, `${basePath}/clientProfiles`), where('ownerId', '==', uid))),
    ]);

    const sessions = sessionsSnap.docs.map(mapSessionDoc);
    const snippets = snippetsSnap.docs.map(mapSnippetDoc);
    const platforms = platformsSnap.docs.map(mapPlatformDoc);
    const skills = skillsSnap.docs.map(mapSkillDoc);
    const expenses = expensesSnap.docs.map(mapExpenseDoc);
    const checklist = checklistSnap.docs.map(mapChecklistDoc);
    const invoices = invoicesSnap.docs.map(mapInvoiceDoc);
    const clientProfiles = clientProfilesSnap.docs.map(mapClientProfileDoc);
    const settings = settingsSnap.exists()
      ? (settingsSnap.data() as Partial<AppSettings>)
      : null;

    const hasRemoteData = Boolean(
      settings ||
        sessions.length > 0 ||
        snippets.length > 0 ||
        platforms.length > 0 ||
        skills.length > 0 ||
        expenses.length > 0 ||
        checklist.length > 0 ||
        invoices.length > 0 ||
        clientProfiles.length > 0
    );

    return {
      hasRemoteData,
      settings,
      sessions,
      snippets,
      platforms,
      skills,
      expenses,
      checklist,
      invoices,
      clientProfiles,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, basePath);
  }
}

/** Merges remote records with local records using updatedAt LWW, honoring deletedAt tombstones */
export function mergeById<T extends { id: string; updatedAt?: string; deletedAt?: string }>(
  local: T[],
  remote: T[],
  fallbackSort?: (a: T, b: T) => number
): T[] {
  const map = new Map<string, T>();
  for (const item of local) {
    map.set(item.id, item);
  }
  for (const rem of remote) {
    const loc = map.get(rem.id);
    if (!loc) {
      map.set(rem.id, rem);
    } else {
      const locTs = Math.max(
        loc.updatedAt ? Date.parse(loc.updatedAt) : 0,
        loc.deletedAt ? Date.parse(loc.deletedAt) : 0
      );
      const remTs = Math.max(
        rem.updatedAt ? Date.parse(rem.updatedAt) : 0,
        rem.deletedAt ? Date.parse(rem.deletedAt) : 0
      );
      if (remTs >= locTs) {
        map.set(rem.id, rem);
      }
    }
  }
  const merged = Array.from(map.values());
  if (fallbackSort) merged.sort(fallbackSort);
  return merged;
}

export function mergeCloudAndLocalWorkspace(
  local: GigHubState,
  remote: CloudWorkspaceSnapshot
): GigHubState {
  const mergedSettings: AppSettings = remote.settings
    ? {
        ...local.settings,
        usdToKes:
          typeof remote.settings.usdToKes === 'number'
            ? remote.settings.usdToKes
            : local.settings.usdToKes,
        fxLastSyncedAt: remote.settings.fxLastSyncedAt ?? local.settings.fxLastSyncedAt,
        dailyGoalUsd:
          typeof remote.settings.dailyGoalUsd === 'number'
            ? remote.settings.dailyGoalUsd
            : local.settings.dailyGoalUsd,
        weeklyGoalUsd:
          typeof remote.settings.weeklyGoalUsd === 'number'
            ? remote.settings.weeklyGoalUsd
            : local.settings.weeklyGoalUsd,
        monthlyGoalUsd:
          typeof remote.settings.monthlyGoalUsd === 'number'
            ? remote.settings.monthlyGoalUsd
            : local.settings.monthlyGoalUsd,
        minHourlyRateUsd:
          typeof remote.settings.minHourlyRateUsd === 'number'
            ? remote.settings.minHourlyRateUsd
            : local.settings.minHourlyRateUsd,
        deductFees:
          typeof remote.settings.deductFees === 'boolean'
            ? remote.settings.deductFees
            : local.settings.deductFees,
        feePercent:
          typeof remote.settings.feePercent === 'number'
            ? remote.settings.feePercent
            : local.settings.feePercent,
        feeLabel: remote.settings.feeLabel ?? local.settings.feeLabel,
        taxReservePercent:
          typeof remote.settings.taxReservePercent === 'number'
            ? remote.settings.taxReservePercent
            : local.settings.taxReservePercent,
        breakReminderMinutes:
          typeof remote.settings.breakReminderMinutes === 'number'
            ? remote.settings.breakReminderMinutes
            : local.settings.breakReminderMinutes,
        idleNudgeMinutes:
          typeof remote.settings.idleNudgeMinutes === 'number'
            ? remote.settings.idleNudgeMinutes
            : local.settings.idleNudgeMinutes,
        soundAlerts:
          typeof remote.settings.soundAlerts === 'boolean'
            ? remote.settings.soundAlerts
            : local.settings.soundAlerts,
        invoiceSenderName:
          remote.settings.invoiceSenderName ?? local.settings.invoiceSenderName,
        invoiceSenderEmail:
          remote.settings.invoiceSenderEmail ?? local.settings.invoiceSenderEmail,
        invoicePaymentDetails:
          remote.settings.invoicePaymentDetails ?? local.settings.invoicePaymentDetails,
        nextInvoiceSeq:
          typeof remote.settings.nextInvoiceSeq === 'number'
            ? Math.max(remote.settings.nextInvoiceSeq, local.settings.nextInvoiceSeq)
            : local.settings.nextInvoiceSeq,
      }
    : local.settings;

  return {
    ...local,
    settings: mergedSettings,
    sessions: mergeById(local.sessions, remote.sessions, (a, b) =>
      b.endedAt.localeCompare(a.endedAt)
    ),
    snippets: mergeById(local.snippets, remote.snippets),
    platforms: mergeById(local.platforms, remote.platforms),
    skills: mergeById(local.skills, remote.skills),
    expenses: mergeById(local.expenses, remote.expenses, (a, b) =>
      b.date.localeCompare(a.date)
    ),
    checklist: mergeById(local.checklist, remote.checklist),
    invoices: mergeById(local.invoices, remote.invoices, (a, b) =>
      b.issuedDate.localeCompare(a.issuedDate)
    ),
    clientProfiles: mergeById(local.clientProfiles, remote.clientProfiles, (a, b) =>
      a.name.localeCompare(b.name)
    ),
  };
}

/** Live multi-device Firestore listeners across all collections */
export function subscribeToCloudWorkspace(
  uid: string,
  callbacks: {
    onSettings: (settings: Partial<AppSettings>) => void;
    onSessions: (sessions: SessionLog[]) => void;
    onSnippets: (snippets: SnippetItem[]) => void;
    onPlatforms: (platforms: PlatformItem[]) => void;
    onSkills: (skills: SkillItem[]) => void;
    onExpenses: (expenses: ExpenseItem[]) => void;
    onChecklist: (checklist: ChecklistItem[]) => void;
    onInvoices: (invoices: SavedInvoice[]) => void;
    onClientProfiles: (profiles: ClientProfile[]) => void;
    onError: (err: unknown) => void;
  }
): () => void {
  const basePath = `users/${uid}`;
  const unsubs = [
    onSnapshot(
      doc(db, `${basePath}/settings`, 'main'),
      (snap) => {
        if (snap.exists() && !snap.metadata.hasPendingWrites) {
          callbacks.onSettings(snap.data() as Partial<AppSettings>);
        }
      },
      callbacks.onError
    ),
    onSnapshot(
      query(collection(db, `${basePath}/sessions`), where('ownerId', '==', uid)),
      (snap) => {
        if (!snap.metadata.hasPendingWrites) {
          callbacks.onSessions(snap.docs.map(mapSessionDoc));
        }
      },
      callbacks.onError
    ),
    onSnapshot(
      query(collection(db, `${basePath}/snippets`), where('ownerId', '==', uid)),
      (snap) => {
        if (!snap.metadata.hasPendingWrites) {
          callbacks.onSnippets(snap.docs.map(mapSnippetDoc));
        }
      },
      callbacks.onError
    ),
    onSnapshot(
      query(collection(db, `${basePath}/platforms`), where('ownerId', '==', uid)),
      (snap) => {
        if (!snap.metadata.hasPendingWrites) {
          callbacks.onPlatforms(snap.docs.map(mapPlatformDoc));
        }
      },
      callbacks.onError
    ),
    onSnapshot(
      query(collection(db, `${basePath}/skills`), where('ownerId', '==', uid)),
      (snap) => {
        if (!snap.metadata.hasPendingWrites) {
          callbacks.onSkills(snap.docs.map(mapSkillDoc));
        }
      },
      callbacks.onError
    ),
    onSnapshot(
      query(collection(db, `${basePath}/expenses`), where('ownerId', '==', uid)),
      (snap) => {
        if (!snap.metadata.hasPendingWrites) {
          callbacks.onExpenses(snap.docs.map(mapExpenseDoc));
        }
      },
      callbacks.onError
    ),
    onSnapshot(
      query(collection(db, `${basePath}/checklist`), where('ownerId', '==', uid)),
      (snap) => {
        if (!snap.metadata.hasPendingWrites) {
          callbacks.onChecklist(snap.docs.map(mapChecklistDoc));
        }
      },
      callbacks.onError
    ),
    onSnapshot(
      query(collection(db, `${basePath}/invoices`), where('ownerId', '==', uid)),
      (snap) => {
        if (!snap.metadata.hasPendingWrites) {
          callbacks.onInvoices(snap.docs.map(mapInvoiceDoc));
        }
      },
      callbacks.onError
    ),
    onSnapshot(
      query(collection(db, `${basePath}/clientProfiles`), where('ownerId', '==', uid)),
      (snap) => {
        if (!snap.metadata.hasPendingWrites) {
          callbacks.onClientProfiles(snap.docs.map(mapClientProfileDoc));
        }
      },
      callbacks.onError
    ),
  ];

  return () => {
    for (const unsub of unsubs) unsub();
  };
}

/** Chunked full push with NO item cap (safely stays under Firestore 500-op batch ceiling) */
export async function pushFullWorkspace(uid: string, state: GigHubState): Promise<number> {
  const basePath = `users/${uid}`;
  const ops: { col: string; id: string; data: Record<string, unknown> }[] = [
    {
      col: `${basePath}/settings`,
      id: 'main',
      data: buildSettingsPayload(uid, state.settings),
    },
  ];

  for (const s of state.sessions) {
    ops.push({ col: `${basePath}/sessions`, id: safeDocId(s.id), data: buildSessionPayload(uid, s, true) });
  }
  for (const sn of state.snippets) {
    ops.push({ col: `${basePath}/snippets`, id: safeDocId(sn.id), data: buildSnippetPayload(uid, sn, true) });
  }
  for (const p of state.platforms) {
    ops.push({ col: `${basePath}/platforms`, id: safeDocId(p.id), data: buildPlatformPayload(uid, p, true) });
  }
  for (const sk of state.skills) {
    ops.push({ col: `${basePath}/skills`, id: safeDocId(sk.id), data: buildSkillPayload(uid, sk, true) });
  }
  for (const ex of state.expenses) {
    ops.push({ col: `${basePath}/expenses`, id: safeDocId(ex.id), data: buildExpensePayload(uid, ex, true) });
  }
  for (const chk of state.checklist) {
    ops.push({ col: `${basePath}/checklist`, id: safeDocId(chk.id), data: buildChecklistPayload(uid, chk, true) });
  }
  for (const inv of state.invoices) {
    ops.push({ col: `${basePath}/invoices`, id: safeDocId(inv.id), data: buildInvoicePayload(uid, inv, true) });
  }
  for (const cp of state.clientProfiles) {
    ops.push({ col: `${basePath}/clientProfiles`, id: safeDocId(cp.id), data: buildClientProfilePayload(uid, cp, true) });
  }

  try {
    const CHUNK_SIZE = 350;
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      const slice = ops.slice(i, i + CHUNK_SIZE);
      for (const op of slice) {
        batch.set(doc(db, op.col, op.id), op.data);
      }
      await batch.commit();
    }
    return ops.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, basePath);
  }
}

async function safeUpsert(
  colPath: string,
  docId: string,
  isNew: boolean,
  buildFn: (includeCreatedAt: boolean) => Record<string, unknown>
): Promise<void> {
  const ref = doc(db, colPath, docId);
  const fullPath = `${colPath}/${docId}`;
  try {
    if (isNew) {
      await setDoc(ref, buildFn(true));
      return;
    }
    try {
      await updateDoc(ref, buildFn(false));
    } catch (updateErr) {
      if (isNotFoundError(updateErr)) {
        await setDoc(ref, buildFn(true));
      } else {
        throw updateErr;
      }
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, fullPath);
  }
}

async function safeTombstone(
  colPath: string,
  docId: string,
  deletedAtIso: string,
  buildCreateFallback: () => Record<string, unknown>
): Promise<void> {
  const ref = doc(db, colPath, docId);
  const fullPath = `${colPath}/${docId}`;
  try {
    try {
      await updateDoc(ref, {
        deletedAt: clampStr(deletedAtIso, 64),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      if (isNotFoundError(err)) {
        await setDoc(ref, buildCreateFallback());
      } else {
        throw err;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, fullPath);
  }
}

export async function syncSettingsDoc(uid: string, settings: AppSettings): Promise<void> {
  const path = `users/${uid}/settings/main`;
  try {
    await setDoc(doc(db, `users/${uid}/settings`, 'main'), buildSettingsPayload(uid, settings));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertSessionDoc(uid: string, s: SessionLog, isNew: boolean): Promise<void> {
  await safeUpsert(`users/${uid}/sessions`, safeDocId(s.id), isNew, (inc) =>
    buildSessionPayload(uid, s, inc)
  );
}
export async function removeSessionDoc(uid: string, s: SessionLog, deletedAtIso: string): Promise<void> {
  await safeTombstone(`users/${uid}/sessions`, safeDocId(s.id), deletedAtIso, () =>
    buildSessionPayload(uid, { ...s, deletedAt: deletedAtIso }, true)
  );
}

export async function upsertSnippetDoc(uid: string, sn: SnippetItem, isNew: boolean): Promise<void> {
  await safeUpsert(`users/${uid}/snippets`, safeDocId(sn.id), isNew, (inc) =>
    buildSnippetPayload(uid, sn, inc)
  );
}
export async function removeSnippetDoc(uid: string, sn: SnippetItem, deletedAtIso: string): Promise<void> {
  await safeTombstone(`users/${uid}/snippets`, safeDocId(sn.id), deletedAtIso, () =>
    buildSnippetPayload(uid, { ...sn, deletedAt: deletedAtIso }, true)
  );
}

export async function upsertPlatformDoc(uid: string, p: PlatformItem, isNew: boolean): Promise<void> {
  await safeUpsert(`users/${uid}/platforms`, safeDocId(p.id), isNew, (inc) =>
    buildPlatformPayload(uid, p, inc)
  );
}
export async function removePlatformDoc(uid: string, p: PlatformItem, deletedAtIso: string): Promise<void> {
  await safeTombstone(`users/${uid}/platforms`, safeDocId(p.id), deletedAtIso, () =>
    buildPlatformPayload(uid, { ...p, deletedAt: deletedAtIso }, true)
  );
}

export async function upsertSkillDoc(uid: string, sk: SkillItem, isNew: boolean): Promise<void> {
  await safeUpsert(`users/${uid}/skills`, safeDocId(sk.id), isNew, (inc) =>
    buildSkillPayload(uid, sk, inc)
  );
}
export async function removeSkillDoc(uid: string, sk: SkillItem, deletedAtIso: string): Promise<void> {
  await safeTombstone(`users/${uid}/skills`, safeDocId(sk.id), deletedAtIso, () =>
    buildSkillPayload(uid, { ...sk, deletedAt: deletedAtIso }, true)
  );
}

export async function upsertExpenseDoc(uid: string, ex: ExpenseItem, isNew: boolean): Promise<void> {
  await safeUpsert(`users/${uid}/expenses`, safeDocId(ex.id), isNew, (inc) =>
    buildExpensePayload(uid, ex, inc)
  );
}
export async function removeExpenseDoc(uid: string, ex: ExpenseItem, deletedAtIso: string): Promise<void> {
  await safeTombstone(`users/${uid}/expenses`, safeDocId(ex.id), deletedAtIso, () =>
    buildExpensePayload(uid, { ...ex, deletedAt: deletedAtIso }, true)
  );
}

export async function upsertChecklistDoc(uid: string, item: ChecklistItem, isNew: boolean): Promise<void> {
  await safeUpsert(`users/${uid}/checklist`, safeDocId(item.id), isNew, (inc) =>
    buildChecklistPayload(uid, item, inc)
  );
}
export async function removeChecklistDoc(uid: string, item: ChecklistItem, deletedAtIso: string): Promise<void> {
  await safeTombstone(`users/${uid}/checklist`, safeDocId(item.id), deletedAtIso, () =>
    buildChecklistPayload(uid, { ...item, deletedAt: deletedAtIso }, true)
  );
}

export async function upsertInvoiceDoc(uid: string, inv: SavedInvoice, isNew: boolean): Promise<void> {
  await safeUpsert(`users/${uid}/invoices`, safeDocId(inv.id), isNew, (inc) =>
    buildInvoicePayload(uid, inv, inc)
  );
}
export async function removeInvoiceDoc(uid: string, inv: SavedInvoice, deletedAtIso: string): Promise<void> {
  await safeTombstone(`users/${uid}/invoices`, safeDocId(inv.id), deletedAtIso, () =>
    buildInvoicePayload(uid, { ...inv, deletedAt: deletedAtIso }, true)
  );
}

export async function upsertClientProfileDoc(
  uid: string,
  cp: ClientProfile,
  isNew: boolean
): Promise<void> {
  await safeUpsert(`users/${uid}/clientProfiles`, safeDocId(cp.id), isNew, (inc) =>
    buildClientProfilePayload(uid, cp, inc)
  );
}
export async function removeClientProfileDoc(
  uid: string,
  cp: ClientProfile,
  deletedAtIso: string
): Promise<void> {
  await safeTombstone(`users/${uid}/clientProfiles`, safeDocId(cp.id), deletedAtIso, () =>
    buildClientProfilePayload(uid, { ...cp, deletedAt: deletedAtIso }, true)
  );
}
