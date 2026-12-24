import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import http from 'http';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL = 'gemini-helium';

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
  app.use(express.json({ limit: '64kb' }));

  app.post('/api/ai/draft-reply', async (req: Request, res: Response) => {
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
      const interaction = await ai.interactions.create({
        model: MODEL,
        input: promptParts.join('\n'),
        system_instruction:
          'You draft ready-to-send freelance proposals and client replies. Do not invent fake credentials, past employers, or links. If specific details are missing, use crisp [brackets] only when essential. Output only the reply text with no intro commentary or markdown fences.',
        generation_config: { thinking_level: 'low' },
        store: false,
      });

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

  app.post('/api/ai/earnings-summary', async (req: Request, res: Response) => {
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
      const interaction = await ai.interactions.create({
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
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'AI returned an empty summary. Please try again.' });
        return;
      }

      const parsed = JSON.parse(rawJson);
      res.json({ summary: parsed });
    } catch (err) {
      const mapped = formatApiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  const httpServer = http.createServer(app);

  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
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

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`GigHub server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
