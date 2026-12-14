import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add your API key in Settings > Secrets to use AI text extraction.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('DEADLINE_EXCEEDED');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

function formatApiError(err: unknown): { status: number; error: string } {
  const raw = err instanceof Error ? err.message : 'Unexpected server error.';
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return { status: 400, error: raw };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      error: 'Gemini API authentication failed. Check your API key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      error: 'Rate limit or quota exceeded on Gemini API. Please wait a moment and try again.',
    };
  }
  return { status: 500, error: raw };
}

interface ConvertRequestBody {
  text?: string;
  tableName?: string;
  instructions?: string;
}

interface NlToSqlColumn {
  name: string;
  sqlType: string;
}

interface NlToSqlTable {
  name: string;
  columns: NlToSqlColumn[];
}

interface NlToSqlRequestBody {
  question?: string;
  tables?: NlToSqlTable[];
  dialect?: string;
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.post('/api/convert', async (req, res) => {
    try {
      const body = req.body as ConvertRequestBody;
      const text = typeof body?.text === 'string' ? body.text.trim() : '';
      const preferredTableName =
        typeof body?.tableName === 'string' ? body.tableName.trim() : '';
      const instructions =
        typeof body?.instructions === 'string' ? body.instructions.trim() : '';

      if (!text) {
        res.status(400).json({ error: 'Input text is required.' });
        return;
      }
      if (text.length > 60000) {
        res.status(400).json({ error: 'Input text exceeds 60,000 character limit.' });
        return;
      }

      const ai = getGeminiClient();

      const promptParts = [
        'Extract structured relational SQL table(s) from the input text below.',
        preferredTableName
          ? `Use "${preferredTableName}" as the primary table name (snake_case).`
          : 'Choose clean, descriptive snake_case table name(s).',
        instructions ? `Additional instructions: ${instructions}` : '',
        'Rules:',
        '- Use clean snake_case SQL identifiers for table and column names (letters, numbers, underscores only; never start with a digit).',
        '- Choose accurate SQL column types from: INTEGER, DECIMAL, BOOLEAN, DATE, TIMESTAMP, VARCHAR, TEXT.',
        '- Include an integer primary key column (like id) if rows represent distinct entities and no natural key exists, or mark a natural unique column as primary key.',
        '- Keep cell values clean and normalized (numbers without currency symbols/commas if column is INTEGER or DECIMAL; ISO YYYY-MM-DD for DATE; "true"/"false" for BOOLEAN).',
        '- Every row must have the exact same number of cells as the table columns array, in the exact same order.',
        '',
        'INPUT TEXT:',
        text,
      ]
        .filter(Boolean)
        .join('\n');

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: promptParts,
          config: {
            systemInstruction:
              'You are a data normalization and SQL schema architect. Convert unstructured or semi-structured text into clean, normalized relational tables with strict column types and accurate values.',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                tables: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: {
                        type: Type.STRING,
                        description: 'Valid snake_case SQL table name.',
                      },
                      description: {
                        type: Type.STRING,
                        description: 'Brief 1-sentence description of what this table represents.',
                      },
                      columns: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            name: { type: Type.STRING },
                            sqlType: { type: Type.STRING },
                            nullable: { type: Type.BOOLEAN },
                            isPrimaryKey: { type: Type.BOOLEAN },
                          },
                          required: ['name', 'sqlType', 'nullable', 'isPrimaryKey'],
                        },
                      },
                      rows: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            cells: {
                              type: Type.ARRAY,
                              items: {
                                type: Type.OBJECT,
                                properties: {
                                  value: { type: Type.STRING },
                                  isNull: { type: Type.BOOLEAN },
                                },
                                required: ['value', 'isNull'],
                              },
                            },
                          },
                          required: ['cells'],
                        },
                      },
                    },
                    required: ['name', 'description', 'columns', 'rows'],
                  },
                },
              },
              required: ['tables'],
            },
          },
        })
      );

      const jsonText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(jsonText) as { tables?: unknown[] };
      if (!Array.isArray(parsed.tables) || parsed.tables.length === 0) {
        res.status(422).json({
          error: 'Could not extract tabular records from the provided text. Try adding more detail or structure.',
        });
        return;
      }

      res.json({ tables: parsed.tables });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.error });
    }
  });

  app.post('/api/nl-to-sql', async (req, res) => {
    try {
      const body = req.body as NlToSqlRequestBody;
      const question = typeof body?.question === 'string' ? body.question.trim() : '';
      const tables = Array.isArray(body?.tables) ? body.tables : [];
      const dialect = typeof body?.dialect === 'string' ? body.dialect : 'SQLite';

      if (!question) {
        res.status(400).json({ error: 'Please enter a question to translate into SQL.' });
        return;
      }
      if (tables.length === 0) {
        res.status(400).json({ error: 'Convert or select at least one table first.' });
        return;
      }

      const schemaContext = tables
        .map(
          (t) =>
            `TABLE ${t.name} (${t.columns.map((c) => `${c.name} ${c.sqlType}`).join(', ')})`
        )
        .join('\n');

      const ai = getGeminiClient();
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: [
            `Available SQL tables:\n${schemaContext}`,
            `Dialect compatibility note: The query will be executed inside an ANSI/SQLite-compatible in-browser SQL engine (${dialect} syntax preferred where compatible with standard SQL SELECT/JOIN/GROUP BY/ORDER BY/LIMIT).`,
            `User question: ${question}`,
            'Return a single executable SQL SELECT query (no markdown fences) and a short 1-sentence explanation.',
          ].join('\n\n'),
          config: {
            systemInstruction:
              'You translate plain-English questions into clean, executable SQL SELECT queries matching the exact provided table and column names.',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                sql: {
                  type: Type.STRING,
                  description: 'Executable SQL query using exact table and column names.',
                },
                explanation: {
                  type: Type.STRING,
                  description: 'One concise sentence explaining what the query computes.',
                },
              },
              required: ['sql', 'explanation'],
            },
          },
        })
      );

      const jsonText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(jsonText) as { sql?: string; explanation?: string };
      if (!parsed.sql) {
        res.status(422).json({ error: 'Unable to generate a SQL query for that request.' });
        return;
      }

      res.json({
        sql: parsed.sql.trim(),
        explanation: parsed.explanation ?? '',
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.error });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
