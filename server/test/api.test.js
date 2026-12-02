// 💡 Node má vlastný test runner (node:test) – žiadny Jest ani Mocha netreba. Spusti: npm test
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db.js';

describe('Linky API', () => {
  let server;
  let db;
  let base;

  before(async () => {
    db = openDatabase(':memory:'); // každý beh testov má čistú databázu v RAM
    const app = createApp({ db, baseUrl: 'http://sho.rt', rateLimitPerMinute: 8, logRequests: false });
    await new Promise((resolve) => {
      server = app.listen(0, resolve); // port 0 = OS pridelí voľný port
    });
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(() => {
    server.closeAllConnections();
    server.close();
    db.close();
  });

  const post = (body) =>
    fetch(`${base}/api/links`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  test('vytvorí krátky odkaz', async () => {
    const res = await post({ url: 'https://nodejs.org/en/learn' });
    assert.equal(res.status, 201);
    const link = await res.json();
    assert.match(link.code, /^[a-zA-Z0-9]{6}$/);
    assert.equal(link.shortUrl, `http://sho.rt/${link.code}`);
    assert.equal(link.clicks, 0);
  });

  test('odmietne neplatnú URL', async () => {
    const res = await post({ url: 'javascript:alert(1)' });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.details[0].field, 'url');
  });

  test('odmietne odkaz do lokálnej siete', async () => {
    const res = await post({ url: 'http://192.168.0.1/admin' });
    assert.equal(res.status, 400);
    assert.match((await res.json()).details[0].message, /súkromné IP/);
  });

  test('vlastný alias musí byť unikátny', async () => {
    assert.equal((await post({ url: 'https://react.dev', alias: 'react' })).status, 201);
    assert.equal((await post({ url: 'https://react.dev', alias: 'react' })).status, 409);
  });

  test('presmeruje a započíta kliknutie', async () => {
    const res = await fetch(`${base}/react`, {
      redirect: 'manual',
      headers: { referer: 'https://google.com/search?q=tajne&session=abc123' },
    });
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), 'https://react.dev');

    const stats = await (await fetch(`${base}/api/links/react`)).json();
    assert.equal(stats.clicks, 1);
    assert.equal(stats.stats.total, 1);
    // uloží sa len doména, nie celá adresa s parametrami
    assert.equal(stats.stats.referrers[0].referrer, 'https://google.com');
    assert.equal(stats.stats.daily.length, 7);
  });

  test('bez JSON hlavičky vráti 415', async () => {
    const res = await fetch(`${base}/api/links`, { method: 'POST', body: 'url=https://example.com' });
    assert.equal(res.status, 415);
  });

  test('nezmyselný kód sa ani nepozrie do databázy', async () => {
    assert.equal((await fetch(`${base}/api/links/${'x'.repeat(200)}`)).status, 404);
    assert.equal((await fetch(`${base}/api/links/a%27%20OR%201=1`)).status, 404);
  });

  test('neexistujúci kód vráti 404', async () => {
    assert.equal((await fetch(`${base}/neexistuje`, { redirect: 'manual' })).status, 404);
  });

  test('zmaže odkaz', async () => {
    assert.equal((await fetch(`${base}/api/links/react`, { method: 'DELETE' })).status, 204);
    assert.equal((await fetch(`${base}/api/links/react`)).status, 404);
  });

  test('posiela bezpečnostné hlavičky', async () => {
    const res = await fetch(`${base}/api/health`);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.match(res.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.equal(res.headers.get('x-powered-by'), null);
  });

  test('rate limit zastaví spam', async () => {
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await post({ url: 'https://example.com' })).status);
    assert.ok(statuses.includes(429), `očakával som 429, dostal som ${statuses}`);
  });
});
