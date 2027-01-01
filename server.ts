import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildOcrPrompt,
  buildOcrSystemInstruction,
  parseOcrTableResponse,
  validateOcrRequestBody,
} from './src/utils/handwritingOcr.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const OCR_MODEL = 'gemini-helium';
const MAX_RETRIES = 2;

let cachedAiClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!cachedAiClient || cachedApiKey !== apiKey) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedApiKey = apiKey;
  }
  return cachedAiClient;
}

function getErrorStatus(err: unknown): number {
  if (!err || typeof err !== 'object') return 500;
  const candidate = err as { status?: unknown; statusCode?: unknown; code?: unknown };
  if (typeof candidate.status === 'number') return candidate.status;
  if (typeof candidate.statusCode === 'number') return candidate.statusCode;
  if (typeof candidate.code === 'number') return candidate.code;
  return 500;
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  return '';
}

function isRetryableError(err: unknown): boolean {
  const status = getErrorStatus(err);
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  const msg = getErrorMessage(err).toLowerCase();
  return msg.includes('timeout') || msg.includes('overloaded') || msg.includes('unavailable');
}

function mapUpstreamError(err: unknown): { status: number; message: string } {
  const status = getErrorStatus(err);
  const raw = getErrorMessage(err).toLowerCase();

  if (
    status === 401 ||
    status === 403 ||
    raw.includes('api key') ||
    raw.includes('api_key') ||
    raw.includes('permission')
  ) {
    return {
      status: 503,
      message:
        'Khóa kết nối dịch vụ nhận diện chữ viết tay chưa hợp lệ. Vui lòng kiểm tra GEMINI_API_KEY trong Settings > Secrets.',
    };
  }
  if (status === 429 || raw.includes('quota') || raw.includes('rate limit')) {
    return {
      status: 429,
      message:
        'Hệ thống nhận diện đang chạm giới hạn lượt dùng tạm thời. Vui lòng thử lại sau ít phút.',
    };
  }
  if (status === 400) {
    return {
      status: 400,
      message: 'Ảnh không thể đọc được. Vui lòng thử ảnh rõ nét hơn (JPG, PNG hoặc WebP).',
    };
  }
  return {
    status: 502,
    message: 'Không thể quét ảnh lúc này. Vui lòng thử lại sau giây lát.',
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runOcrWithRetry(
  ai: GoogleGenAI,
  imageBase64: string,
  mimeType: string,
  prompt: string,
  systemInstruction: string
): Promise<string> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: OCR_MODEL,
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: imageBase64,
          },
          {
            type: 'text',
            text: prompt,
          },
        ],
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
      });

      const output =
        typeof interaction.output_text === 'string'
          ? interaction.output_text.trim()
          : '';
      return output;
    } catch (err) {
      lastError = err;
      if (attempt < MAX_RETRIES && isRetryableError(err)) {
        const delayMs = 450 * Math.pow(2, attempt) + Math.floor(Math.random() * 180);
        await sleep(delayMs);
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/ocr-handwriting', async (req: Request, res: Response) => {
    const validation = validateOcrRequestBody(req.body);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Chưa cấu hình khóa dịch vụ nhận diện chữ viết tay. Vui lòng thiết lập GEMINI_API_KEY trong Settings > Secrets.',
      });
      return;
    }

    const { imageBase64, mimeType, language, format } = validation.value;
    const prompt = buildOcrPrompt({ language, format });
    const systemInstruction = buildOcrSystemInstruction(format);

    try {
      const rawOutput = await runOcrWithRetry(
        ai,
        imageBase64,
        mimeType,
        prompt,
        systemInstruction
      );
      if (format === 'table') {
        const parsed = parseOcrTableResponse(rawOutput);
        res.json({ text: parsed.text, tables: parsed.tables });
        return;
      }
      res.json({ text: rawOutput, tables: [] });
    } catch (err) {
      console.error('[ocr-handwriting] upstream error:', getErrorStatus(err));
      const mapped = mapUpstreamError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Handle oversized/malformed JSON gracefully without leaking internals
  app.use(
    (
      err: unknown,
      req: Request,
      res: Response,
      next: (err?: unknown) => void
    ) => {
      if (req.path.startsWith('/api/')) {
        const status = getErrorStatus(err);
        if (status === 413) {
          res.status(413).json({
            error: 'Ảnh quá lớn để tải lên. Vui lòng chọn ảnh nhỏ hơn 8 MB.',
          });
          return;
        }
        res.status(400).json({
          error: 'Dữ liệu gửi lên không hợp lệ.',
        });
        return;
      }
      next(err);
    }
  );

  // Unknown API endpoints return JSON 404 instead of SPA index.html
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Không tìm thấy đường dẫn API.' });
  });

  const isProduction = process.env.NODE_ENV === 'production';
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.use((req: Request, res: Response, next) => {
        if (req.method !== 'GET' || req.path.startsWith('/api/')) {
          next();
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, HOST, () => {
    console.log(`Server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
