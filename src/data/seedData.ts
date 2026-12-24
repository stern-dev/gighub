import type { GigHubState } from '../types';

export const SAMPLE_RECORD_IDS = new Set<string>([
  'seed_s1', 'seed_s2', 'seed_s3', 'seed_s4', 'seed_s5',
  'snip_1', 'snip_2', 'snip_3', 'snip_4', 'snip_5',
  'plat_1', 'plat_2', 'plat_3', 'plat_4', 'plat_5', 'plat_6',
  'sk_1', 'sk_2', 'sk_3', 'sk_4', 'sk_5', 'sk_6', 'sk_7', 'sk_8',
  'exp_1', 'exp_2',
  'chk_1', 'chk_2', 'chk_3', 'chk_4',
]);

export function isSampleRecordId(id: string): boolean {
  return SAMPLE_RECORD_IDS.has(id);
}

function isoHoursAgo(hoursAgo: number): string {
  return new Date(Date.now() - hoursAgo * 3600 * 1000).toISOString();
}

function isoDaysAgo(daysAgo: number, hourOfDay = 11): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hourOfDay, 15, 0, 0);
  return d.toISOString();
}

export function createSeedState(): GigHubState {
  const now = new Date().toISOString();

  return {
    version: 4,
    settings: {
      usdToKes: 129.0,
      dailyGoalUsd: 60.0,
      weeklyGoalUsd: 300.0,
      monthlyGoalUsd: 1200.0,
      minHourlyRateUsd: 15.0,
      deductFees: true,
      feePercent: 3.5,
      feeLabel: 'M-PESA FX',
      taxReservePercent: 5.0,
      breakReminderMinutes: 50,
      idleNudgeMinutes: 5,
      soundAlerts: true,
      invoiceSenderName: '',
      invoiceSenderEmail: '',
      invoicePaymentDetails: 'M-PESA / Payoneer / PayPal details here',
      nextInvoiceSeq: 1001,
      lastRatesByPlatform: {
        DataAnnotation: 22.0,
        Mercor: 35.0,
        Upwork: 28.0,
        Mindrift: 18.0,
        Outlier: 16.0,
        Alignerr: 25.0,
        Custom: 15.0,
      },
    },
    sessions: [
      {
        id: 'seed_s1',
        platform: 'DataAnnotation',
        taskType: 'Coding',
        payMode: 'hourly',
        rateUsd: 24.0,
        taskCount: 1,
        activeSeconds: 4500, // 1h 15m
        idleSeconds: 300,
        earnedUsd: 30.0,
        fxRateAtLog: 129.0,
        feePercentAtLog: 3.5,
        payoutStatus: 'pending',
        note: 'TypeScript debugging prompt comparison batch',
        startedAt: isoHoursAgo(2.2),
        endedAt: isoHoursAgo(0.8),
      },
      {
        id: 'seed_s2',
        platform: 'Upwork',
        taskType: 'Research',
        payMode: 'per-task',
        rateUsd: 14.0,
        taskCount: 1,
        activeSeconds: 2400, // 40m -> $21/hr effective
        idleSeconds: 120,
        earnedUsd: 14.0,
        fxRateAtLog: 129.0,
        feePercentAtLog: 3.5,
        payoutStatus: 'processing',
        note: 'API competitor matrix deliverable (fixed milestone)',
        startedAt: isoHoursAgo(4.1),
        endedAt: isoHoursAgo(3.4),
      },
      {
        id: 'seed_s3',
        platform: 'Mercor',
        taskType: 'AI Training',
        payMode: 'hourly',
        rateUsd: 35.0,
        taskCount: 1,
        activeSeconds: 5400, // 1h 30m
        idleSeconds: 420,
        earnedUsd: 52.5,
        fxRateAtLog: 129.0,
        feePercentAtLog: 3.5,
        payoutStatus: 'pending',
        note: 'Reasoning rubric scoring & rewrite review',
        startedAt: isoDaysAgo(1, 10),
        endedAt: isoDaysAgo(1, 12),
      },
      {
        id: 'seed_s4',
        platform: 'Mindrift',
        taskType: 'Data Labeling',
        payMode: 'hourly',
        rateUsd: 12.5,
        taskCount: 1,
        activeSeconds: 3600, // 1h
        idleSeconds: 180,
        earnedUsd: 12.5,
        fxRateAtLog: 129.0,
        feePercentAtLog: 3.5,
        payoutStatus: 'paid',
        paidAt: isoDaysAgo(1, 16),
        note: 'Short QA tag verification queue',
        startedAt: isoDaysAgo(2, 14),
        endedAt: isoDaysAgo(2, 15),
      },
      {
        id: 'seed_s5',
        platform: 'DataAnnotation',
        taskType: 'AI Training',
        payMode: 'hourly',
        rateUsd: 22.0,
        taskCount: 1,
        activeSeconds: 7200, // 2h
        idleSeconds: 540,
        earnedUsd: 44.0,
        fxRateAtLog: 129.0,
        feePercentAtLog: 3.5,
        payoutStatus: 'paid',
        paidAt: isoDaysAgo(1, 12),
        note: 'Factuality verification on multi-turn dialogues',
        startedAt: isoDaysAgo(3, 9),
        endedAt: isoDaysAgo(3, 11),
      },
    ],
    snippets: [
      {
        id: 'snip_1',
        title: 'AI Response Comparison Rubric',
        category: 'AI Rubrics',
        tags: ['rlhf', 'evaluation', 'rubric'],
        pinned: true,
        copyCount: 14,
        updatedAt: now,
        content: `Overall Verdict: Response [A/B] is [much better / slightly better].

1. Instruction Following: [Met all explicit constraints / Missed X constraint]
2. Truthfulness & Grounding: [No hallucinations / Minor factual issue in paragraph X]
3. Completeness & Depth: [Thorough yet concise / Too verbose or omitted Y]
4. Clarity & Formatting: [Clean structure, scannable markdown / Hard to read]

Summary Rationale:
Response [A/B] wins primarily because it directly addresses the user's goal while avoiding [specific flaw in the other response].`,
      },
      {
        id: 'snip_2',
        title: 'Upwork Technical Proposal Starter',
        category: 'Cover Letters',
        tags: ['upwork', 'react', 'typescript'],
        pinned: true,
        copyCount: 9,
        updatedAt: now,
        content: `Hi [Client Name],

I noticed you need [specific outcome from job post]. I recently built a similar [feature/app] using React, TypeScript, and Tailwind CSS with a focus on fast load times and clean maintainability.

How I would approach this:
- First, audit [key requirement/repo/design] and confirm edge cases.
- Next, deliver an interactive working build within [timeframe] for quick feedback.
- Finally, tighten responsive layouts and hand over clean, documented code.

Are you available for a quick message exchange today to confirm [1 specific clarifying question]?

Best,
[Your Name]`,
      },
      {
        id: 'snip_3',
        title: 'Code Evaluation Checklist',
        category: 'Code Reviews',
        tags: ['coding', 'bugs', 'qa'],
        pinned: true,
        copyCount: 7,
        updatedAt: now,
        content: `Correctness:
- Runs without syntax/runtime errors on standard and edge inputs (empty, null, large).
- Logic satisfies every requirement stated in the prompt.

Security & Cleanliness:
- No hardcoded secrets or unsafe HTML/SQL string interpolation.
- Readable variable names, modular functions, minimal duplication.

Explanation Quality:
- Accurately summarizes changes made and notes time/space complexity where relevant.`,
      },
      {
        id: 'snip_4',
        title: 'Polite Scope / Timeline Update',
        category: 'Client Replies',
        tags: ['client', 'deadline', 'communication'],
        pinned: false,
        copyCount: 5,
        updatedAt: now,
        content: `Hi [Client Name],

Quick progress update on [task/milestone]: I have completed [completed part] and tested the core flow. To ensure [quality detail / edge case] is rock solid, I'd like to share the final build by [new realistic time].

Let me know if you'd like to preview the current branch in the meantime. Thanks!`,
      },
      {
        id: 'snip_5',
        title: 'Fact-Check Citation Note',
        category: 'Task Notes',
        tags: ['research', 'sources'],
        pinned: false,
        copyCount: 3,
        updatedAt: now,
        content: `Claim checked: "[exact claim]"
Verdict: [Supported / Partially Supported / Contradicted / Unverifiable]
Primary source: [URL]
Relevant quote/detail: "[short excerpt]"
Date verified: ${new Date().toISOString().slice(0, 10)}`,
      },
    ],
    platforms: [
      {
        id: 'plat_1',
        name: 'DataAnnotation',
        status: 'Active',
        portalUrl: 'https://www.dataannotation.tech',
        defaultRateUsd: 22,
        payoutSchedule: 'Weekly · PayPal',
        feePercent: 4.4,
        holdDays: 7,
        notes: 'Coding & reasoning projects pay $24-$40/hr. Keep timer paused during breaks.',
        updatedAt: now,
      },
      {
        id: 'plat_2',
        name: 'Mercor',
        status: 'Active',
        portalUrl: 'https://work.mercor.com',
        defaultRateUsd: 35,
        payoutSchedule: 'Bi-weekly · Stripe / Direct',
        feePercent: 1.5,
        holdDays: 14,
        notes: 'Domain specialist tasks; requires crisp technical rationales.',
        updatedAt: now,
      },
      {
        id: 'plat_3',
        name: 'Upwork',
        status: 'Active',
        portalUrl: 'https://www.upwork.com',
        defaultRateUsd: 28,
        payoutSchedule: 'Weekly / Milestone · Payoneer',
        feePercent: 10.0,
        holdDays: 5,
        notes: 'Factor 10% platform fee + withdrawal FX when quoting fixed tasks.',
        updatedAt: now,
      },
      {
        id: 'plat_4',
        name: 'Mindrift',
        status: 'Assessment Pending',
        portalUrl: 'https://mindrift.ai',
        defaultRateUsd: 18,
        payoutSchedule: 'Bi-weekly · Payoneer',
        feePercent: 2.0,
        holdDays: 14,
        notes: 'Complete style-guide quiz before unlocking full prompt writing queue.',
        updatedAt: now,
      },
      {
        id: 'plat_5',
        name: 'Outlier',
        status: 'Waitlisted',
        portalUrl: 'https://outlier.ai',
        defaultRateUsd: 16,
        payoutSchedule: 'Weekly · PayPal / AirTM',
        feePercent: 3.5,
        holdDays: 7,
        notes: 'Check dashboard Mondays for new regional coding onboarding waves.',
        updatedAt: now,
      },
      {
        id: 'plat_6',
        name: 'Alignerr',
        status: 'Applied',
        portalUrl: 'https://www.alignerr.com',
        defaultRateUsd: 25,
        payoutSchedule: 'Bi-weekly · Deel',
        feePercent: 2.0,
        holdDays: 14,
        notes: 'Submitted Python/TypeScript profile; awaiting technical interview link.',
        updatedAt: now,
      },
    ],
    skills: [
      {
        id: 'sk_1',
        title: 'Master structured rubric rationales (RLHF)',
        track: 'AI Evaluation & Prompting',
        priority: 'High',
        completed: true,
        targetDate: '2026-12-15',
        notes: 'Use concise claim -> evidence -> verdict structure.',
      },
      {
        id: 'sk_2',
        title: 'Practice adversarial prompt red-teaming',
        track: 'AI Evaluation & Prompting',
        priority: 'High',
        completed: false,
        targetDate: '2027-01-10',
        notes: 'Document 10 multi-turn edge-case failure patterns.',
      },
      {
        id: 'sk_3',
        title: 'Complete 30 TypeScript & Python debugging drills',
        track: 'Full-Stack & Python',
        priority: 'High',
        completed: true,
        targetDate: '2026-12-20',
        notes: 'Focus on async race conditions, typing, and complexity analysis.',
      },
      {
        id: 'sk_4',
        title: 'Build a reusable API testing harness in Python',
        track: 'Full-Stack & Python',
        priority: 'Medium',
        completed: false,
        targetDate: '2027-01-22',
        notes: 'Useful for both coding evaluations and Upwork deliverables.',
      },
      {
        id: 'sk_5',
        title: 'Pass Mindrift writing & citation assessment',
        track: 'Assessments & Certifications',
        priority: 'High',
        completed: false,
        targetDate: '2026-12-28',
        notes: 'Block 90 uninterrupted minutes with quiet workspace.',
      },
      {
        id: 'sk_6',
        title: 'Complete SQL intermediate qualification test',
        track: 'Assessments & Certifications',
        priority: 'Medium',
        completed: false,
        targetDate: '2027-02-01',
        notes: 'Window functions, CTEs, and query optimization.',
      },
      {
        id: 'sk_7',
        title: 'Publish 2 clean case studies on GitHub / portfolio',
        track: 'Portfolio & Proposals',
        priority: 'Medium',
        completed: true,
        targetDate: '2026-12-10',
        notes: 'Include live screenshots and short problem/outcome summaries.',
      },
      {
        id: 'sk_8',
        title: 'Refine 3 niche Upwork proposal templates',
        track: 'Portfolio & Proposals',
        priority: 'Low',
        completed: false,
        targetDate: '2027-01-05',
        notes: 'Tailor specifically for dashboards, automation, and AI eval tooling.',
      },
    ],
    expenses: [
      {
        id: 'exp_1',
        title: 'Home Fibre Internet (Safaricom / Zuku)',
        category: 'Internet',
        amountKes: 2999,
        date: new Date().toISOString().slice(0, 10),
        recurring: true,
        note: 'Monthly primary connection for remote tasks',
        updatedAt: now,
      },
      {
        id: 'exp_2',
        title: 'AI & Dev Tools Subscription',
        category: 'Software & AI',
        amountKes: 2580,
        date: new Date().toISOString().slice(0, 10),
        recurring: true,
        note: 'Monthly coding & research productivity tools',
        updatedAt: now,
      },
    ],
    checklist: [
      {
        id: 'chk_1',
        text: 'Check DataAnnotation & Mercor task queues',
        done: true,
        dateKey: new Date().toISOString().slice(0, 10),
        updatedAt: now,
      },
      {
        id: 'chk_2',
        text: 'Log at least 3 focused work hours',
        done: false,
        dateKey: new Date().toISOString().slice(0, 10),
        updatedAt: now,
      },
      {
        id: 'chk_3',
        text: 'Send 1–2 tailored proposals or follow-ups',
        done: false,
        dateKey: new Date().toISOString().slice(0, 10),
        updatedAt: now,
      },
      {
        id: 'chk_4',
        text: 'Review payout status & wrap daily summary',
        done: false,
        dateKey: new Date().toISOString().slice(0, 10),
        updatedAt: now,
      },
    ],
    invoices: [],
    clientProfiles: [],
    timer: {
      status: 'idle',
      platform: 'DataAnnotation',
      customPlatform: '',
      taskType: 'AI Training',
      payMode: 'hourly',
      rateUsd: 22.0,
      taskCount: 1,
      note: '',
      sessionStartedAt: null,
      accumulatedActiveMs: 0,
      activeStartedAtMs: null,
      accumulatedIdleMs: 0,
      idleStartedAtMs: null,
      pomodoroEnabled: false,
      pomodoroMinutes: 25,
      pomodoroBreakMinutes: 5,
    },
  };
}
