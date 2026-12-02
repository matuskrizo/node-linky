import { Router } from 'express';
import { z } from 'zod';
import { HttpError, requireJson, validateBody } from './middleware.js';
import { CODE_PATTERN, generateCode, RESERVED_CODES } from './shortCode.js';
import { checkTargetUrl } from './urlSafety.js';

/** Schéma sa skladá až tu, lebo kontrola "nevedie späť na nás" potrebuje poznať baseUrl. */
function createLinkSchema(baseUrl) {
  const selfHost = new URL(baseUrl).host;
  return z.object({
    url: z
      .string()
      .trim()
      .pipe(z.url({ protocol: /^https?$/, error: 'Zadaj platnú adresu začínajúcu http:// alebo https://' }))
      .superRefine((url, ctx) => {
        const problem = checkTargetUrl(url, { selfHost });
        if (problem) ctx.addIssue({ code: 'custom', message: problem });
      }),
    alias: z
      .string()
      .trim()
      .regex(CODE_PATTERN, 'Alias: 3–32 znakov, len písmená, čísla, - a _')
      .refine((a) => !RESERVED_CODES.has(a.toLowerCase()), 'Tento alias je rezervovaný')
      .optional(),
  });
}

/** REST API: /api/links */
export function linksRouter({ repo, baseUrl, createLimiter }) {
  const router = Router();
  const schema = createLinkSchema(baseUrl);

  // router.param: spustí sa pre každú routu s :code ešte pred handlerom.
  // Nezmyselné hodnoty (príliš dlhé, so špeciálnymi znakmi) sa vôbec nedostanú k databáze.
  router.param('code', (req, res, next, code) => {
    if (!CODE_PATTERN.test(code)) throw new HttpError(404, 'Odkaz neexistuje');
    next();
  });
  const toDto = (link) => ({ ...link, shortUrl: `${baseUrl}/${link.code}` });

  router.get('/', (req, res) => {
    res.json(repo.list().map(toDto));
  });

  // Middlewary sa dajú reťaziť aj pre jednu routu: najprv limit, potom validácia, potom logika.
  router.post('/', createLimiter, requireJson, validateBody(schema), (req, res) => {
    const { url, alias } = req.body;

    if (alias && repo.findByCode(alias)) {
      throw new HttpError(409, `Alias „${alias}“ už niekto používa`);
    }

    let code = alias;
    if (!code) {
      do code = generateCode();
      while (repo.findByCode(code) || RESERVED_CODES.has(code.toLowerCase()));
    }

    const link = repo.create(code, url);
    // 201 Created + hlavička Location = správna REST odpoveď na vytvorenie zdroja.
    res.status(201).location(`/api/links/${code}`).json(toDto(link));
  });

  router.get('/:code', (req, res) => {
    const link = repo.get(req.params.code);
    if (!link) throw new HttpError(404, 'Odkaz neexistuje');
    res.json({ ...toDto(link), stats: repo.stats(link.code) });
  });

  router.delete('/:code', (req, res) => {
    if (!repo.remove(req.params.code)) throw new HttpError(404, 'Odkaz neexistuje');
    res.status(204).end();
  });

  return router;
}

/** Samotné presmerovanie: GET /:code → 302 na pôvodnú URL. */
export function redirectRouter({ repo }) {
  const router = Router();

  router.get('/:code', (req, res, next) => {
    if (!CODE_PATTERN.test(req.params.code)) return next();
    const link = repo.findByCode(req.params.code);
    if (!link) return next(); // nepoznáme → nech to vybaví 404 handler

    repo.recordClick(link.code, {
      referrer: referrerOrigin(req.get('referer')),
      userAgent: req.get('user-agent')?.slice(0, 256) ?? null,
    });

    // 302 (dočasné) namiesto 301 (trvalé): prehliadač si 301 zapamätá
    // a ďalšie kliknutia by už vôbec nedorazili na server → neboli by štatistiky.
    res.redirect(302, link.url);
  });

  return router;
}

/**
 * 🔒 Súkromie: z Referer hlavičky si uložíme len doménu (https://twitter.com), nie celú adresu.
 * Plná URL môže obsahovať tokeny, e-maily či ID relácie v query parametroch – tie nechceme mať v DB
 * (GDPR: zbieraj len to, čo naozaj potrebuješ).
 */
function referrerOrigin(referer) {
  if (!referer) return null;
  try {
    const { protocol, origin } = new URL(referer);
    return protocol === 'http:' || protocol === 'https:' ? origin : null;
  } catch {
    return null; // nezmyselná hlavička – ignorujeme
  }
}
