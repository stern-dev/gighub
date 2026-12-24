import 'dotenv/config';
import express, {
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import path from 'path';
import fs from 'fs';
import http from 'http';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL = 'gemini-helium';
const AI_RATE_LIMIT_WINDOW_MS = 60_000;
const AI_RATE_LIMIT_MAX = 20;
const AI_REQUEST_TIMEOUT_MS = 25_000;
const MAX_RATE_KEYS = 5_000;

interface RateBucket {
  count: number;
  resetAt: number;
}

const aiRateBuckets = new Map<string, RateBucket>();

function pruneRateBuckets(now: number) {
  if (aiRateBuckets.size < MAX_RATE_KEYS) return;
  for (const [key, bucket] of aiRateBuckets.entries()) {
    if (bucket.resetAt <= now) aiRateBuckets.delete(key);
  }
  if (aiRateBuckets.size >= MAX_RATE_KEYS) {
    aiRateBuckets.clear();
  }
}

function aiRateLimiter(req: Request, res: Response, next: NextFunction) {
  const now = Date.now();
  pruneRateBuckets(now);

  const clientIp =
    (typeof req.ip === 'string' && req.ip.trim()) ||
    req.socket.remoteAddress ||
    'unknown';

  const existing = aiRateBuckets.get(clientIp);
  if (!existing || existing.resetAt <= now) {
    const fresh: RateBucket = { count: 1, resetAt: now + AI_RATE_LIMIT_WINDOW_MS };
    aiRateBuckets.set(clientIp, fresh);
    res.setHeader('X-RateLimit-Limit', String(AI_RATE_LIMIT_MAX));
    res.setHeader('X-RateLimit-Remaining', String(AI_RATE_LIMIT_MAX - 1));
    next();
    return;
  }

  if (existing.count >= AI_RATE_LIMIT_MAX) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    res.setHeader('X-RateLimit-Limit', String(AI_RATE_LIMIT_MAX));
    res.setHeader('X-RateLimit-Remaining', '0');
    res.status(429).json({
      error: `Too many AI requests. Please wait ${retryAfterSec}s and try again.`,
    });
    return;
  }

  existing.count += 1;
  res.setHeader('X-RateLimit-Limit', String(AI_RATE_LIMIT_MAX));
  res.setHeader(
    'X-RateLimit-Remaining',
    String(Math.max(0, AI_RATE_LIMIT_MAX - existing.count))
  );
  next();
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('AI request timed out'));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function clampText(val: unknown, max: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, max);
}

function clampNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function formatApiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  const lower = msg.toLowerCase();
  if (lower.includes('timed out')) {
    return {
      status: 504,
      message: 'AI took too long to respond. Please try again.',
    };
  }
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'AI key was rejected. Check your attached GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'AI rate limit or quota reached. Try again shortly or check your API plan in Settings > Secrets.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: 'The configured AI model is unavailable right now.',
    };
  }
  return {
    status: 502,
    message: 'AI request failed. Please try again in a moment.',
  };
}

interface TopMetricRow {
  label: string;
  netHourlyUsd: number;
  totalUsd?: number;
  hours?: number;
}

function sanitizeTopRows(raw: unknown): TopMetricRow[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 6).map((item) => {
    const obj = item as Record<string, unknown>;
    return {
      label: clampText(obj?.label, 60) || 'Unknown',
      netHourlyUsd: Math.max(0, clampNum(obj?.netHourlyUsd, 0)),
      totalUsd: Math.max(0, clampNum(obj?.totalUsd, 0)),
      hours: Math.max(0, clampNum(obj?.hours, 0)),
    };
  });
}

async function startServer() {
  const app = express();
  const startedAt = Date.now();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline security headers compatible with preview iframes and Firebase OAuth popups
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), interest-cohort=()'
    );
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });

  app.use(express.json({ limit: '64kb' }));

  // Clean JSON parse / payload size error handling (no HTML stack traces)
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    const bodyErr = err as { type?: string; status?: number };
    if (bodyErr?.type === 'entity.too.large' || bodyErr?.status === 413) {
      res.status(413).json({ error: 'Request payload is too large.' });
      return;
    }
    if (bodyErr?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    next(err);
  });

  // Lightweight readiness check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      status: 'ok',
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
      aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  app.post('/api/ai/draft-reply', aiRateLimiter, async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Check Settings > Secrets to enable AI drafting.',
      });
      return;
    }

    const brief = clampText(req.body?.brief, 4000);
    const toneRaw = clampText(req.body?.tone, 30);
    const tone =
      toneRaw === 'Warm' || toneRaw === 'Technical' ? toneRaw : 'Concise';
    const baseSnippet = clampText(req.body?.baseSnippet, 3000);
    const rateNote = clampText(req.body?.rateNote, 200);
    const userName = clampText(req.body?.userName, 100);

    if (!brief) {
      res.status(400).json({ error: 'Paste the client message or job brief first.' });
      return;
    }

    const toneGuidance =
      tone === 'Warm'
        ? 'Friendly, confident, approachable, and human.'
        : tone === 'Technical'
        ? 'Precise, engineering-minded, focused on methodology and deliverables.'
        : 'Direct, crisp, scannable, under 140 words.';

    const promptParts = [
      `Write a tailored freelancer proposal or client reply to the following brief.`,
      `Tone: ${tone} (${toneGuidance})`,
      userName ? `Sender name: ${userName}` : '',
      rateNote ? `Rate / availability note: ${rateNote}` : '',
      baseSnippet
        ? `\nReference snippet / style to adapt from:\n"""\n${baseSnippet}\n"""`
        : '',
      `\nClient message / job brief:\n"""\n${brief}\n"""`,
    ].filter(Boolean);

    try {
      const interaction = await withTimeout(
        ai.interactions.create({
          model: MODEL,
          input: promptParts.join('\n'),
          system_instruction:
            'You draft ready-to-send freelance proposals and client replies. Do not invent fake credentials, past employers, or links. If specific details are missing, use crisp [brackets] only when essential. Output only the reply text with no intro commentary or markdown fences.',
          generation_config: { thinking_level: 'low' },
          store: false,
        }),
        AI_REQUEST_TIMEOUT_MS
      );

      const draft = interaction.output_text?.trim();
      if (!draft) {
        res.status(502).json({ error: 'AI returned an empty draft. Please try again.' });
        return;
      }

      res.json({ draft });
    } catch (err) {
      const mapped = formatApiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/ai/earnings-summary', aiRateLimiter, async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Check Settings > Secrets to enable AI insights.',
      });
      return;
    }

    const sessionsCount = Math.max(0, Math.round(clampNum(req.body?.sessionsCount, 0)));
    if (sessionsCount === 0) {
      res.status(400).json({ error: 'Log at least one session in this period to generate insights.' });
      return;
    }

    const periodLabel = clampText(req.body?.periodLabel, 60) || 'Recent period';
    const totalUsd = Math.max(0, clampNum(req.body?.totalUsd, 0));
    const totalNetKes = Math.max(0, clampNum(req.body?.totalNetKes, 0));
    const totalExpensesKes = Math.max(0, clampNum(req.body?.totalExpensesKes, 0));
    const netProfitKes = clampNum(req.body?.netProfitKes, 0);
    const taxReserveKes = Math.max(0, clampNum(req.body?.taxReserveKes, 0));
    const taxReservePercent = Math.max(0, Math.min(80, clampNum(req.body?.taxReservePercent, 0)));
    const usdToKes = Math.max(0.01, clampNum(req.body?.usdToKes, 129));
    const activeHours = Math.max(0, clampNum(req.body?.activeHours, 0));
    const dailyGoalUsd = Math.max(0, clampNum(req.body?.dailyGoalUsd, 0));
    const pendingUsd = Math.max(0, clampNum(req.body?.pendingUsd, 0));
    const paidUsd = Math.max(0, clampNum(req.body?.paidUsd, 0));
    const topPlatforms = sanitizeTopRows(req.body?.topPlatforms);
    const topTaskTypes = sanitizeTopRows(req.body?.topTaskTypes);

    const payloadSummary = JSON.stringify({
      periodLabel,
      sessionsCount,
      activeHours: Number(activeHours.toFixed(2)),
      grossUsd: Number(totalUsd.toFixed(2)),
      netRevenueKes: Math.round(totalNetKes),
      expensesKes: Math.round(totalExpensesKes),
      trueNetProfitKes: Math.round(netProfitKes),
      taxReservePercent,
      taxReserveKes: Math.round(taxReserveKes),
      usdToKes: Number(usdToKes.toFixed(2)),
      dailyGoalUsd,
      pendingUsd: Number(pendingUsd.toFixed(2)),
      paidUsd: Number(paidUsd.toFixed(2)),
      topPlatforms,
      topTaskTypes,
    });

    try {
      const interaction = await withTimeout(
        ai.interactions.create({
          model: MODEL,
          input: `Analyze this freelancer earnings snapshot and return crisp JSON insights:\n${payloadSummary}`,
          system_instruction:
            'You are a practical freelance finance analyst for a remote worker earning USD and spending in KES. Be concise, concrete, and grounded strictly in the provided numbers (never invent figures). Keep each field short (1 sentence max per bullet).',
          generation_config: { thinking_level: 'low' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                headline: {
                  type: 'string',
                  description: 'One sharp summary sentence covering net momentum and hours.',
                },
                highlights: {
                  type: 'array',
                  items: { type: 'string' },
                  description: '3 concise bullet observations on earnings, payouts, and costs.',
                },
                topOpportunity: {
                  type: 'string',
                  description: 'Best-paying platform or task type insight based on net USD/hr.',
                },
                taxNote: {
                  type: 'string',
                  description: 'Practical reminder on KES tax reserve or expense ratio.',
                },
                nextShiftAction: {
                  type: 'string',
                  description: 'One concrete, actionable focus tip for the next shift.',
                },
              },
              required: ['headline', 'highlights', 'topOpportunity', 'taxNote', 'nextShiftAction'],
            },
          },
        }),
        AI_REQUEST_TIMEOUT_MS
      );

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'AI returned an empty summary. Please try again.' });
        return;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawJson);
      } catch {
        res.status(502).json({ error: 'AI returned an unreadable summary. Please try again.' });
        return;
      }
      res.json({ summary: parsed });
    } catch (err) {
      const mapped = formatApiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Unknown API routes always return JSON 404 instead of SPA HTML
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  const httpServer = http.createServer(app);

  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    const assetsDir = path.join(distDir, 'assets');

    // Immutable long-lived cache for Vite-hashed build chunks
    if (fs.existsSync(assetsDir)) {
      app.use(
        '/assets',
        express.static(assetsDir, {
          immutable: true,
          maxAge: '1y',
          fallthrough: false,
        })
      );
    }

    // Revalidate HTML, manifest, and service worker on every check
    app.use(
      express.static(distDir, {
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            base === 'index.html' ||
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'manifest.webmanifest'
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );

    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
        ws: {
          server: httpServer,
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Final error handler to prevent leaked stack traces
  app.use((_err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) return;
    res.status(500).json({ error: 'Unexpected server error.' });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`GigHub server listening on http://localhost:${PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down cleanly...`);
    httpServer.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
