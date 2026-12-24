import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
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
  ExpenseItem,
  GigHubState,
  PlatformItem,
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
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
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
  if (s.paidAt) {
    payload.paidAt = clampStr(s.paidAt, 64);
  }
  if (includeCreatedAt) {
    payload.createdAt = serverTimestamp();
  }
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
  if (includeCreatedAt) {
    payload.createdAt = serverTimestamp();
  }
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
  if (includeCreatedAt) {
    payload.createdAt = serverTimestamp();
  }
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
  if (sk.resourceUrl) payload.resourceUrl = clampStr(sk.resourceUrl, 400);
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
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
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
}

export async function pullCloudWorkspace(uid: string): Promise<CloudWorkspaceSnapshot> {
  const basePath = `users/${uid}`;
  try {
    const settingsRef = doc(db, `${basePath}/settings`, 'main');
    const [
      settingsSnap,
      sessionsSnap,
      snippetsSnap,
      platformsSnap,
      skillsSnap,
      expensesSnap,
      checklistSnap,
    ] = await Promise.all([
      getDoc(settingsRef),
      getDocs(query(collection(db, `${basePath}/sessions`), where('ownerId', '==', uid), limit(250))),
      getDocs(query(collection(db, `${basePath}/snippets`), where('ownerId', '==', uid), limit(150))),
      getDocs(query(collection(db, `${basePath}/platforms`), where('ownerId', '==', uid), limit(100))),
      getDocs(query(collection(db, `${basePath}/skills`), where('ownerId', '==', uid), limit(150))),
      getDocs(query(collection(db, `${basePath}/expenses`), where('ownerId', '==', uid), limit(200))),
      getDocs(query(collection(db, `${basePath}/checklist`), where('ownerId', '==', uid), limit(120))),
    ]);

    const sessions: SessionLog[] = sessionsSnap.docs.map((d) => {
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
        note: String(x.note ?? ''),
        startedAt: String(x.startedAt ?? new Date().toISOString()),
        endedAt: String(x.endedAt ?? new Date().toISOString()),
        updatedAt: timestampToIso(x.updatedAt),
      };
    });

    const snippets: SnippetItem[] = snippetsSnap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        title: String(x.title ?? ''),
        category: x.category,
        tags: Array.isArray(x.tags) ? x.tags.map(String) : [],
        content: String(x.content ?? ''),
        pinned: Boolean(x.pinned),
        copyCount: Number(x.copyCount ?? 0),
        updatedAt: timestampToIso(x.updatedAt),
      };
    });

    const platforms: PlatformItem[] = platformsSnap.docs.map((d) => {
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
        notes: String(x.notes ?? ''),
        updatedAt: timestampToIso(x.updatedAt),
      };
    });

    const skills: SkillItem[] = skillsSnap.docs.map((d) => {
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
        updatedAt: timestampToIso(x.updatedAt),
      };
    });

    const expenses: ExpenseItem[] = expensesSnap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        title: String(x.title ?? ''),
        category: x.category,
        amountKes: Number(x.amountKes ?? 0),
        date: String(x.date ?? new Date().toISOString().slice(0, 10)),
        recurring: Boolean(x.recurring),
        note: String(x.note ?? ''),
        updatedAt: timestampToIso(x.updatedAt),
      };
    });

    const checklist: ChecklistItem[] = checklistSnap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        text: String(x.text ?? ''),
        done: Boolean(x.done),
        dateKey: String(x.dateKey ?? new Date().toISOString().slice(0, 10)),
        updatedAt: timestampToIso(x.updatedAt),
      };
    });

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
        checklist.length > 0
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
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, basePath);
  }
}

/** Merges remote records with local unsynced records using updatedAt LWW without clobbering local-only items */
function mergeById<T extends { id: string; updatedAt?: string }>(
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
      const locTs = loc.updatedAt ? Date.parse(loc.updatedAt) : 0;
      const remTs = rem.updatedAt ? Date.parse(rem.updatedAt) : 0;
      if (remTs >= locTs) {
        map.set(rem.id, { ...loc, ...rem });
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
  };
}

export async function pushFullWorkspace(uid: string, state: GigHubState): Promise<void> {
  const basePath = `users/${uid}`;
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, `${basePath}/settings`, 'main'),
      buildSettingsPayload(uid, state.settings)
    );

    // Bounded to stay comfortably within Firestore 500-op batch limits
    for (const s of state.sessions.slice(0, 120)) {
      batch.set(
        doc(db, `${basePath}/sessions`, safeDocId(s.id)),
        buildSessionPayload(uid, s, true)
      );
    }
    for (const sn of state.snippets.slice(0, 70)) {
      batch.set(
        doc(db, `${basePath}/snippets`, safeDocId(sn.id)),
        buildSnippetPayload(uid, sn, true)
      );
    }
    for (const p of state.platforms.slice(0, 50)) {
      batch.set(
        doc(db, `${basePath}/platforms`, safeDocId(p.id)),
        buildPlatformPayload(uid, p, true)
      );
    }
    for (const sk of state.skills.slice(0, 70)) {
      batch.set(
        doc(db, `${basePath}/skills`, safeDocId(sk.id)),
        buildSkillPayload(uid, sk, true)
      );
    }
    for (const ex of state.expenses.slice(0, 80)) {
      batch.set(
        doc(db, `${basePath}/expenses`, safeDocId(ex.id)),
        buildExpensePayload(uid, ex, true)
      );
    }
    for (const chk of state.checklist.slice(0, 60)) {
      batch.set(
        doc(db, `${basePath}/checklist`, safeDocId(chk.id)),
        buildChecklistPayload(uid, chk, true)
      );
    }
    await batch.commit();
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
      // If the user edited a local-only or seed item before pushing to cloud,
      // gracefully create it instead of failing with not-found.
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

export async function removeSessionDoc(uid: string, id: string): Promise<void> {
  const docId = safeDocId(id);
  const path = `users/${uid}/sessions/${docId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/sessions`, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertSnippetDoc(uid: string, sn: SnippetItem, isNew: boolean): Promise<void> {
  await safeUpsert(`users/${uid}/snippets`, safeDocId(sn.id), isNew, (inc) =>
    buildSnippetPayload(uid, sn, inc)
  );
}

export async function removeSnippetDoc(uid: string, id: string): Promise<void> {
  const docId = safeDocId(id);
  const path = `users/${uid}/snippets/${docId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/snippets`, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertPlatformDoc(uid: string, p: PlatformItem, isNew: boolean): Promise<void> {
  await safeUpsert(`users/${uid}/platforms`, safeDocId(p.id), isNew, (inc) =>
    buildPlatformPayload(uid, p, inc)
  );
}

export async function removePlatformDoc(uid: string, id: string): Promise<void> {
  const docId = safeDocId(id);
  const path = `users/${uid}/platforms/${docId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/platforms`, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertSkillDoc(uid: string, sk: SkillItem, isNew: boolean): Promise<void> {
  await safeUpsert(`users/${uid}/skills`, safeDocId(sk.id), isNew, (inc) =>
    buildSkillPayload(uid, sk, inc)
  );
}

export async function removeSkillDoc(uid: string, id: string): Promise<void> {
  const docId = safeDocId(id);
  const path = `users/${uid}/skills/${docId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/skills`, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertExpenseDoc(uid: string, ex: ExpenseItem, isNew: boolean): Promise<void> {
  await safeUpsert(`users/${uid}/expenses`, safeDocId(ex.id), isNew, (inc) =>
    buildExpensePayload(uid, ex, inc)
  );
}

export async function removeExpenseDoc(uid: string, id: string): Promise<void> {
  const docId = safeDocId(id);
  const path = `users/${uid}/expenses/${docId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/expenses`, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertChecklistDoc(
  uid: string,
  item: ChecklistItem,
  isNew: boolean
): Promise<void> {
  await safeUpsert(`users/${uid}/checklist`, safeDocId(item.id), isNew, (inc) =>
    buildChecklistPayload(uid, item, inc)
  );
}

export async function removeChecklistDoc(uid: string, id: string): Promise<void> {
  const docId = safeDocId(id);
  const path = `users/${uid}/checklist/${docId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/checklist`, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
