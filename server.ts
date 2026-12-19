import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction =
  process.env.NODE_ENV === 'production' ||
  Boolean(process.env.K_SERVICE) ||
  process.env.npm_lifecycle_event === 'start';

// Lazily initialize Gemini client so container startup never fails before a request arrives
let cachedAi: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI {
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAi;
}

interface IncomingChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

interface CoachRequestBody {
  mode?: 'coach' | 'search' | 'maps';
  message?: string;
  history?: IncomingChatTurn[];
  activitySummary?: string;
  location?: { lat: number; lng: number } | null;
}

interface ExtractedSource {
  title?: string;
  url: string;
  type: 'web' | 'place';
  reviewSnippets?: string[];
}

const app = express();
app.use(express.json({ limit: '1mb' }));

// Lightweight health check for Cloud Run
app.get('/api/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'ok' });
});

app.post('/api/coach', async (req: Request, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error:
        'AI Coach is temporarily unavailable because GEMINI_API_KEY is not configured in the server environment.',
    });
    return;
  }

  try {
    const ai = getAiClient();
    const body = (req.body ?? {}) as CoachRequestBody;
    const mode = body.mode === 'search' || body.mode === 'maps' ? body.mode : 'coach';
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const history = Array.isArray(body.history) ? body.history.slice(-10) : [];
    const activitySummary =
      typeof body.activitySummary === 'string' ? body.activitySummary.slice(0, 2500) : '';

    if (!message) {
      res.status(400).json({ error: 'Please enter a message for the AI Coach.' });
      return;
    }

    const baseRole = [
      'You are FitStreak Coach, an encouraging, practical, safety-first student fitness and movement coach.',
      'Your audience is students balancing classes, tuition, homework, and screen time.',
      'Keep replies concise, structured with clean bullet points when helpful, and actionable (realistic 10–30 minute sessions, warm-ups, hydration, posture resets, and habit cues).',
      'Always tailor advice directly to the student activity summary provided below whenever relevant. Never invent fake logs.',
      'Include a brief gentle reminder when appropriate to stop if feeling pain or dizziness; never provide medical diagnoses.',
      activitySummary ? `\n--- STUDENT ACTIVITY DATA ---\n${activitySummary}\n--- END DATA ---` : '',
    ].join('\n');

    const conversationContext = history
      .filter((t) => (t.role === 'user' || t.role === 'assistant') && typeof t.content === 'string')
      .map((t) => `${t.role === 'user' ? 'Student' : 'Coach'}: ${t.content.slice(0, 1200)}`)
      .join('\n\n');

    const promptInput = conversationContext
      ? `Previous conversation:\n${conversationContext}\n\nLatest student message:\n${message}`
      : message;

    // Configure tools per mode (Note: google_maps cannot be combined with google_search)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let tools: any[] | undefined;
    let modeInstruction = baseRole;

    if (mode === 'search') {
      tools = [{ type: 'google_search' }];
      modeInstruction +=
        '\n\nYou are in Live Research mode. Use Google Search grounding to answer with up-to-date, evidence-based fitness, recovery, ergonomics, or student health guidance. Keep claims accurate and concise.';
    } else if (mode === 'maps') {
      const hasCoords =
        body.location &&
        Number.isFinite(body.location.lat) &&
        Number.isFinite(body.location.lng);
      tools = [
        hasCoords
          ? {
              type: 'google_maps',
              latitude: body.location!.lat,
              longitude: body.location!.lng,
            }
          : { type: 'google_maps' },
      ];
      modeInstruction +=
        '\n\nYou are in Nearby Places mode. Use Google Maps grounding to suggest real parks, running tracks, cycling trails, outdoor courts, or fitness spots suitable for a student. Mention practical tips like best time to go or approximate session idea.';
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: promptInput,
      system_instruction: modeInstruction,
      ...(tools ? { tools } : {}),
      store: false,
    });

    const text = interaction.output_text?.trim() ?? '';

    const sourcesByUrl = new Map<string, ExtractedSource>();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const steps = (interaction.steps ?? []) as any[];

    for (const step of steps) {
      if (step.type === 'google_maps_result') {
        for (const resultItem of step.result ?? []) {
          for (const place of resultItem.places ?? []) {
            if (place?.url && !sourcesByUrl.has(place.url)) {
              const snippets = Array.isArray(place.review_snippets)
                ? place.review_snippets
                    .map((s: unknown) =>
                      typeof s === 'string'
                        ? s
                        : (s as { text?: string; snippet?: string })?.text ??
                          (s as { snippet?: string })?.snippet ??
                          '',
                    )
                    .filter(Boolean)
                    .slice(0, 2)
                : undefined;
              sourcesByUrl.set(place.url, {
                title: place.name || 'Google Maps Place',
                url: place.url,
                type: 'place',
                reviewSnippets: snippets,
              });
            }
          }
        }
      } else if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'place_citation' && ann.url && !sourcesByUrl.has(ann.url)) {
                const snippets = Array.isArray(ann.review_snippets)
                  ? ann.review_snippets
                      .map((s: unknown) =>
                        typeof s === 'string'
                          ? s
                          : (s as { text?: string; snippet?: string })?.text ?? '',
                      )
                      .filter(Boolean)
                      .slice(0, 2)
                  : undefined;
                sourcesByUrl.set(ann.url, {
                  title: ann.name || 'Google Maps Place',
                  url: ann.url,
                  type: 'place',
                  reviewSnippets: snippets,
                });
              } else if (ann.type === 'url_citation' && ann.url && !sourcesByUrl.has(ann.url)) {
                sourcesByUrl.set(ann.url, {
                  title: ann.title || ann.url,
                  url: ann.url,
                  type: mode === 'maps' ? 'place' : 'web',
                });
              }
            }
          }
        }
      }
    }

    res.json({
      text: text || 'I could not generate a response for that prompt. Please try rephrasing.',
      sources: Array.from(sourcesByUrl.values()),
      mode,
    });
  } catch (err: unknown) {
    console.error('Error in /api/coach:', err);
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
      res.status(403).json({
        error: 'Gemini API key permission issue. Please check Settings > Secrets.',
      });
      return;
    }
    if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
      res.status(429).json({
        error: 'AI Coach rate limit reached. Please wait a moment and try again.',
      });
      return;
    }
    res.status(500).json({
      error: `Unable to reach FitStreak Coach right now: ${message}`,
    });
  }
});

async function startServer() {
  const distDir = path.resolve(__dirname, 'dist');

  if (isProduction) {
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    } else {
      app.get('/', (_req: Request, res: Response) => {
        res.status(200).send('FitStreak server is running.');
      });
    }
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FitStreak server running on http://0.0.0.0:${PORT} (mode: ${isProduction ? 'production' : 'development'})`);
  });
}

void startServer();
