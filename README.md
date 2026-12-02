# 🔗 Linky – skracovač odkazov s analytikou

Vložíš dlhú URL → dostaneš krátky odkaz (`localhost:3000/aB3xY9`). Keď naň niekto klikne, server ho presmeruje
a zapíše si kliknutie (kedy, odkiaľ prišiel, aký prehliadač). V dashboarde vidíš štatistiky za posledných 7 dní.

**Toto je najbežnejší typ Node.js backendu:** REST API nad databázou, ktoré používa frontend.

Potrebuješ **Node.js 22.13+** (kvôli vstavanej SQLite, over cez `node -v`).

```bash
npm install
npm run dev      # → http://localhost:5173
npm test         # testy API (node:test)
```

Voliteľne: skopíruj `server/.env.example` na `server/.env` a uprav port či limit.

## Ako to funguje

```
React (5173) ──fetch /api/links──▶ Vite proxy ──▶ Express (3000) ──▶ SQLite (server/data/linky.db)
Prehliadač ──GET /aB3xY9──────────────────────────▶ Express ──302──▶ https://pôvodná-adresa
```

| Endpoint | Čo robí |
|----------|---------|
| `GET /api/links` | zoznam odkazov s počtom kliknutí |
| `POST /api/links` | vytvorí odkaz `{ url, alias? }` → `201 Created` |
| `GET /api/links/:code` | detail + štatistiky |
| `DELETE /api/links/:code` | zmaže odkaz → `204 No Content` |
| `GET /:code` | presmerovanie + zápis kliknutia |

Vyskúšaj API aj bez frontendu:

```bash
curl -X POST localhost:3000/api/links -H 'Content-Type: application/json' -d '{"url":"https://nodejs.org","alias":"node"}'
curl -i localhost:3000/node          # uvidíš 302 a hlavičku Location
curl localhost:3000/api/links/node   # štatistiky (prehliadač: "Skript / CLI")
```

## Kde v kóde nájdeš Node.js v praxi

| Koncept | Súbor | Prečo sa to robí |
|---------|-------|------------------|
| Konfigurácia cez env premenné, `--env-file` | `server/src/config.js`, `server/package.json` | rovnaký kód beží lokálne aj na serveri, mení sa len prostredie |
| Oddelenie `app` od `listen` | `server/src/app.js`, `index.js` | testy si vytvoria appku s DB v RAM a pustia ju na náhodnom porte |
| Middleware reťaz | `server/src/middleware.js`, `app.js` | logovanie, limity, validácia a chyby na jednom mieste, nie v každej route |
| Validácia vstupu (Zod) | `server/src/routes.js` | nikdy never dátam od klienta – `javascript:` URL by bola bezpečnostná diera |
| Centrálny error handler | `server/src/middleware.js` | klient dostane čistú JSON chybu, nikdy stack trace |
| Rate limiting | `server/src/middleware.js` | ochrana pred spamom/botmi (`429 Too Many Requests`) |
| SQLite + prepared statements | `server/src/db.js`, `linksRepo.js` | ochrana pred SQL injection; repozitár oddeľuje SQL od HTTP |
| `node:crypto` | `server/src/shortCode.js` | nepredvídateľné kódy (Math.random sa dá uhádnuť) |
| HTTP sémantika | `server/src/routes.js` | 201 + Location, 204, 302 vs 301, 404, 409 |
| Graceful shutdown | `server/src/index.js` | pri reštarte dobehnú požiadavky a DB sa korektne zavrie |
| Statické súbory v produkcii | `server/src/app.js` | `npm run build && npm start` = jedna appka na jednom porte |
| Testy bez knižníc | `server/test/api.test.js` | `node:test` + `fetch` sú v Node vstavané |

Na strane Reactu: `@tanstack/react-query` (cache, `refetchInterval` – počty kliknutí sa obnovujú samé),
typovaný API klient v `client/src/api.ts` a zobrazenie validačných chýb zo servera pri konkrétnom poli.

## Bezpečnosť a kontroly

| Ochrana | Kde | Proti čomu |
|---------|-----|-----------|
| Bezpečnostné hlavičky (CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy`) | `middleware.js` → `securityHeaders` | XSS, clickjacking, únik adresy krátkeho odkazu |
| Kontrola cieľovej URL | `urlSafety.js` | phishing cez odkazy do lokálnej siete / na `169.254.169.254`, `user:heslo@`, presmerovacie slučky |
| Validácia vstupu (Zod) + `415` pre ne-JSON | `routes.js`, `middleware.js` | neplatné a podvrhnuté dáta |
| `router.param('code')` | `routes.js` | nezmyselné parametre sa nedostanú k databáze |
| Prepared statements | `linksRepo.js` | SQL injection |
| Rate limiting | `middleware.js` → `rateLimit` | spam a boti |
| Kontrola env premenných pri štarte | `config.js` | server s chybnou konfiguráciou vôbec nenaštartuje |
| Len doména z `Referer`, skrátený User-Agent | `routes.js` | zbieranie zbytočných osobných údajov (GDPR) |
| Limit veľkosti tela (`10kb`), skrytý `X-Powered-By`, chyby bez stack trace | `app.js`, `middleware.js` | DoS veľkými požiadavkami, prezrádzanie detailov |

Všetko je pokryté testami v `server/test/` (`npm test`).

## Úlohy na rozšírenie

1. **Expirácia odkazov** – pridaj stĺpec `expires_at`; po vypršaní vráť `410 Gone`.
2. **QR kód** – endpoint `GET /api/links/:code/qr.svg` (balík `qrcode`). Nastav správny `Content-Type`.
3. **Prihlasovanie** – každý používateľ vidí len svoje odkazy (JWT v hlavičke `Authorization`, middleware `requireAuth`).
4. **Krajina návštevníka** – z IP adresy (`req.ip`) cez GeoIP databázu, nový graf v dashboarde.
5. **Výkon** – kliknutia neukladaj hneď, ale zbieraj ich v pamäti a zapisuj dávkovo raz za sekundu (pozor na shutdown!).
6. **Prechod na PostgreSQL** – prepíš iba `linksRepo.js` a `db.js`. Ak musíš meniť routy, repozitár nebol dobre oddelený.
