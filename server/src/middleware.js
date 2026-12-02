// Middleware = funkcia (req, res, next), ktorou prejde požiadavka predtým, než dorazí do routy.
// Takto sa v praxi riešia "prierezové" veci: logovanie, autentifikácia, limity, validácia, chyby.

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/**
 * Bezpečnostné HTTP hlavičky (to isté, čo robí populárny balík `helmet`, len ručne a čitateľne).
 * Prehliadaču nimi povieme, čo stránka smie a nesmie – obrana do hĺbky proti XSS, clickjackingu a pod.
 */
export function securityHeaders(req, res, next) {
  res.set({
    // Nehádaj typ súboru podľa obsahu – JSON nikdy nespúšťaj ako skript.
    'X-Content-Type-Options': 'nosniff',
    // Stránku nesmie nikto vložiť do <iframe> (clickjacking).
    'X-Frame-Options': 'DENY',
    // Cieľová stránka sa nedozvie, z ktorého krátkeho odkazu návštevník prišiel.
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    // CSP: skripty, štýly a požiadavky len z vlastnej domény. Aj keby sa do stránky
    // dostal cudzí <script>, prehliadač ho nespustí.
    'Content-Security-Policy': [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self'",
      "img-src 'self' data:",
      "connect-src 'self'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; '),
  });
  next();
}

/** Zaloguje každú požiadavku aj s časom spracovania. */
export function requestLogger(req, res, next) {
  const start = process.hrtime.bigint();
  // 'finish' sa vyvolá, keď je odpoveď celá odoslaná – Response je EventEmitter.
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(`${req.method} ${req.originalUrl} → ${res.statusCode} (${ms.toFixed(1)} ms)`);
  });
  next();
}

/**
 * Jednoduchý rate limiter (fixné okno, v pamäti).
 * V produkcii s viacerými inštanciami servera by počítadlá museli byť zdieľané, napr. v Redise.
 */
export function rateLimit({ windowMs, max }) {
  const hits = new Map(); // ip -> { count, resetAt }

  // Upratovanie starých záznamov, aby Map nerástla donekonečna.
  // .unref() = tento časovač nebráni procesu skončiť (dôležité napr. v testoch).
  setInterval(() => {
    const now = Date.now();
    for (const [ip, entry] of hits) if (entry.resetAt <= now) hits.delete(ip);
  }, windowMs).unref();

  return (req, res, next) => {
    const now = Date.now();
    let entry = hits.get(req.ip);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(req.ip, entry);
    }
    entry.count++;

    res.set({
      'RateLimit-Limit': String(max),
      'RateLimit-Remaining': String(Math.max(0, max - entry.count)),
      'RateLimit-Reset': String(Math.ceil((entry.resetAt - now) / 1000)),
    });

    if (entry.count > max) {
      throw new HttpError(429, 'Príliš veľa požiadaviek, skús to o chvíľu.');
    }
    next();
  };
}

/**
 * POST/PUT/PATCH musia posielať JSON. Inak by express.json() telo potichu ignoroval
 * a klient by dostal mätúcu chybu "chýba url" namiesto jasného "zlý formát".
 */
export function requireJson(req, res, next) {
  if (['POST', 'PUT', 'PATCH'].includes(req.method) && !req.is('application/json')) {
    throw new HttpError(415, 'Očakávam telo vo formáte JSON (Content-Type: application/json)');
  }
  next();
}

/** Overí req.body podľa Zod schémy. Do routy sa dostanú už len čisté, overené dáta. */
export const validateBody = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body ?? {});
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    throw new HttpError(400, 'Neplatné údaje', details);
  }
  req.body = result.data;
  next();
};

export function notFound(req, res) {
  res.status(404).json({ error: `Nenašlo sa: ${req.method} ${req.originalUrl}` });
}

/**
 * Centrálne spracovanie chýb – Express ho spozná podľa 4 parametrov.
 * 💡 Express 5 sem automaticky pošle aj chyby z async funkcií (v Express 4 si to musel riešiť sám).
 */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  const status = err.status ?? err.statusCode ?? 500;
  if (status >= 500) console.error(err);
  res.status(status).json({
    // Klientovi nikdy neukazuj detaily interných chýb (stack trace, SQL...).
    error: status >= 500 ? 'Interná chyba servera' : err.message,
    ...(err.details && { details: err.details }),
  });
}
