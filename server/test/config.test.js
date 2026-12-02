import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadConfig } from '../src/config.js';

test('predvolené hodnoty', () => {
  const config = loadConfig({});
  assert.equal(config.port, 3000);
  assert.equal(config.baseUrl, 'http://localhost:3000');
  assert.equal(config.rateLimitPerMinute, 20);
});

test('prečíta a prevedie hodnoty z prostredia', () => {
  const config = loadConfig({ PORT: '8080', BASE_URL: 'https://sho.rt/', RATE_LIMIT_PER_MINUTE: '5' });
  assert.equal(config.port, 8080);
  assert.equal(config.baseUrl, 'https://sho.rt'); // lomka na konci odstránená
  assert.equal(config.rateLimitPerMinute, 5);
});

test('zlá konfigurácia zastaví štart s čitateľnou chybou', () => {
  assert.throws(() => loadConfig({ PORT: '30OO' }), /PORT/);
  assert.throws(() => loadConfig({ BASE_URL: 'sho.rt' }), /BASE_URL/);
  assert.throws(() => loadConfig({ RATE_LIMIT_PER_MINUTE: '0' }), /RATE_LIMIT_PER_MINUTE/);
});
