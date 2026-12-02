// Repozitár = jediné miesto, kde sa píše SQL. Routy nevedia nič o databáze,
// takže ju neskôr vieš vymeniť (napr. za PostgreSQL) bez prepisovania API.

export function createLinksRepo(db) {
  // 💡 Prepared statements: SQL sa skompiluje raz a hodnoty sa dosadzujú bezpečne
  // (ochrana pred SQL injection – nikdy nelep vstup od používateľa priamo do SQL reťazca).
  const stmt = {
    insert: db.prepare('INSERT INTO links (code, url) VALUES (?, ?)'),
    findByCode: db.prepare('SELECT code, url FROM links WHERE code = ?'),
    getWithClicks: db.prepare(`
      SELECT l.code, l.url, l.created_at AS createdAt, COUNT(c.id) AS clicks
      FROM links l LEFT JOIN clicks c ON c.code = l.code
      WHERE l.code = ?
      GROUP BY l.code`),
    list: db.prepare(`
      SELECT l.code, l.url, l.created_at AS createdAt, COUNT(c.id) AS clicks
      FROM links l LEFT JOIN clicks c ON c.code = l.code
      GROUP BY l.code
      ORDER BY l.rowid DESC`),
    remove: db.prepare('DELETE FROM links WHERE code = ?'),
    insertClick: db.prepare('INSERT INTO clicks (code, referrer, user_agent) VALUES (?, ?, ?)'),
    daily: db.prepare(`
      SELECT date(clicked_at) AS day, COUNT(*) AS clicks
      FROM clicks
      WHERE code = ? AND clicked_at >= datetime('now', 'start of day', '-6 days')
      GROUP BY day`),
    referrers: db.prepare(`
      SELECT COALESCE(referrer, '(priamy prístup)') AS referrer, COUNT(*) AS clicks
      FROM clicks WHERE code = ?
      GROUP BY 1 ORDER BY 2 DESC LIMIT 5`),
    userAgents: db.prepare(`
      SELECT user_agent AS userAgent, COUNT(*) AS clicks
      FROM clicks WHERE code = ? GROUP BY user_agent`),
  };

  return {
    list: () => stmt.list.all(),
    findByCode: (code) => stmt.findByCode.get(code),
    get: (code) => stmt.getWithClicks.get(code),

    create(code, url) {
      stmt.insert.run(code, url);
      return stmt.getWithClicks.get(code);
    },

    remove: (code) => stmt.remove.run(code).changes > 0,

    recordClick(code, { referrer, userAgent }) {
      stmt.insertClick.run(code, referrer, userAgent);
    },

    stats(code) {
      // Posledných 7 dní – aj dni bez kliknutí, aby graf nemal diery.
      const byDay = new Map(stmt.daily.all(code).map((r) => [r.day, r.clicks]));
      const daily = [];
      for (let i = 6; i >= 0; i--) {
        const day = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
        daily.push({ day, clicks: byDay.get(day) ?? 0 });
      }

      const browsers = new Map();
      for (const { userAgent, clicks } of stmt.userAgents.all(code)) {
        const name = detectBrowser(userAgent);
        browsers.set(name, (browsers.get(name) ?? 0) + clicks);
      }

      return {
        total: [...browsers.values()].reduce((a, b) => a + b, 0),
        daily,
        referrers: stmt.referrers.all(code),
        browsers: [...browsers]
          .map(([browser, clicks]) => ({ browser, clicks }))
          .sort((a, b) => b.clicks - a.clicks),
      };
    },
  };
}

function detectBrowser(ua = '') {
  if (!ua) return 'Neznámy';
  if (/curl|wget|httpie|node|undici/i.test(ua)) return 'Skript / CLI';
  if (/bot|crawler|spider|preview/i.test(ua)) return 'Bot';
  if (/edg\//i.test(ua)) return 'Edge';
  if (/firefox\//i.test(ua)) return 'Firefox';
  if (/chrome\//i.test(ua)) return 'Chrome';
  if (/safari\//i.test(ua)) return 'Safari';
  return 'Iný';
}
