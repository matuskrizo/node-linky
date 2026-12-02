import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { openDatabase } from './db.js';

let config;
try {
  config = loadConfig();
} catch (err) {
  console.error(`❌ ${err.message}`);
  process.exit(1);
}

const db = openDatabase(config.dbFile);
const app = createApp({
  db,
  baseUrl: config.baseUrl,
  rateLimitPerMinute: config.rateLimitPerMinute,
});

const server = app.listen(config.port, (err) => {
  if (err) {
    console.error(err.code === 'EADDRINUSE' ? `❌ Port ${config.port} je obsadený.` : err);
    process.exit(1);
  }
  console.log(`🔗 Linky API beží na ${config.baseUrl}  (databáza: ${config.dbFile})`);
});

// 💡 Graceful shutdown: pri Ctrl+C (SIGINT) alebo pri reštarte kontajnera (SIGTERM)
// dobehnú rozbehnuté požiadavky a databáza sa korektne zavrie. Bez toho môžeš prísť o dáta.
function shutdown(signal) {
  console.log(`\n${signal} → ukončujem server...`);
  server.close(() => {
    db.close();
    console.log('Hotovo 👋');
    process.exit(0);
  });
  // Poistka: ak by niečo viselo, po 5 s proces ukonči natvrdo.
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
