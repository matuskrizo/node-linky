import path from 'node:path';
import { z } from 'zod';

// 💡 V praxi: konfigurácia sa nečíta z kódu, ale z premenných prostredia (tzv. 12-factor app).
// Na lokále ich máš v .env, na serveri ich nastaví hosting (Railway, Render, Docker, ...).
//
// Premenné prostredia sú vždy len reťazce a ľahko sa v nich spraví preklep (PORT=30OO).
// Preto ich pri štarte overíme. Server so zlou konfiguráciou radšej vôbec nenaštartuje
// ("fail fast"), než aby bežal a padal až pri prvom používateľovi.

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  BASE_URL: z
    .url({ protocol: /^https?$/, error: 'BASE_URL musí byť http(s) adresa, napr. https://sho.rt' })
    .transform((u) => u.replace(/\/+$/, '')) // bez lomky na konci, aby nevzniklo http://x//kod
    .optional(),
  DB_FILE: z.string().min(1).optional(),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).max(10_000).default(20),
});

export function loadConfig(env = process.env) {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  • ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Neplatná konfigurácia v premenných prostredia:\n${lines.join('\n')}`);
  }

  const { PORT, BASE_URL, DB_FILE, RATE_LIMIT_PER_MINUTE } = parsed.data;
  return {
    port: PORT,
    // Adresa, pod ktorou je server vidieť zvonka – z nej skladáme krátke URL.
    baseUrl: BASE_URL ?? `http://localhost:${PORT}`,
    // import.meta.dirname = priečinok tohto súboru (Node 20.11+), takže cesta nezávisí od toho, odkiaľ server spustíš.
    dbFile: DB_FILE ?? path.resolve(import.meta.dirname, '..', 'data', 'linky.db'),
    rateLimitPerMinute: RATE_LIMIT_PER_MINUTE,
  };
}
