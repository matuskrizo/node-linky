import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createLinksRepo } from './linksRepo.js';
import { errorHandler, notFound, rateLimit, requestLogger, securityHeaders } from './middleware.js';
import { linksRouter, redirectRouter } from './routes.js';

const clientDist = path.resolve(import.meta.dirname, '../../client/dist');

/**
 * Aplikácia je oddelená od spustenia servera (index.js).
 * Vďaka tomu ju testy vedia vytvoriť s in-memory databázou a pustiť na náhodnom porte.
 */
export function createApp({ db, baseUrl, rateLimitPerMinute = 20, logRequests = true }) {
  const repo = createLinksRepo(db);
  const app = express();

  app.disable('x-powered-by'); // neprezrádzaj, na čom server beží
  app.set('trust proxy', 'loopback'); // za proxy (Vite, nginx) ber IP z X-Forwarded-For

  if (logRequests) app.use(requestLogger);
  app.use(securityHeaders);
  app.use(express.json({ limit: '10kb' })); // telo požiadavky → req.body (s limitom veľkosti!)

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', uptimeSeconds: Math.round(process.uptime()) });
  });

  app.use(
    '/api/links',
    linksRouter({
      repo,
      baseUrl,
      createLimiter: rateLimit({ windowMs: 60_000, max: rateLimitPerMinute }),
    }),
  );
  app.use('/api', notFound);

  // V produkcii server servíruje aj zbuildovaný React (npm run build) → jeden port, jedna aplikácia.
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
  } else {
    app.get('/', (req, res) => {
      res.type('text').send('Linky API beží. Frontend v dev režime nájdeš na http://localhost:5173');
    });
  }

  app.use(redirectRouter({ repo }));
  app.use(notFound);
  app.use(errorHandler); // vždy ako posledný

  return app;
}
