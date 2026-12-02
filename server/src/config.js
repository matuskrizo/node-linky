import path from 'node:path';

// 💡 V praxi: konfigurácia sa nečíta z kódu, ale z premenných prostredia (tzv. 12-factor app).
// Na lokále ich máš v .env, na serveri ich nastaví hosting (Railway, Render, Docker, ...).
const port = Number(process.env.PORT ?? 3000);

export const config = {
  port,
  // Adresa, pod ktorou je server vidieť zvonka – z nej skladáme krátke URL.
  baseUrl: process.env.BASE_URL ?? `http://localhost:${port}`,
  // import.meta.dirname = priečinok tohto súboru (Node 20.11+), takže cesta nezávisí od toho, odkiaľ server spustíš.
  dbFile: process.env.DB_FILE ?? path.resolve(import.meta.dirname, '..', 'data', 'linky.db'),
  rateLimitPerMinute: Number(process.env.RATE_LIMIT_PER_MINUTE ?? 20),
};
