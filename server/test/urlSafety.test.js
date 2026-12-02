import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { checkTargetUrl, MAX_URL_LENGTH } from '../src/urlSafety.js';

const opts = { selfHost: 'sho.rt' };

describe('checkTargetUrl', () => {
  test('pustí bežné verejné adresy', () => {
    for (const url of ['https://nodejs.org/en/learn', 'http://example.com:8080/a?b=c', 'https://8.8.8.8/']) {
      assert.equal(checkTargetUrl(url, opts), null, url);
    }
  });

  test('zamietne lokálne a súkromné adresy', () => {
    for (const url of [
      'http://localhost:3000',
      'http://api.localhost',
      'http://printer.local',
      'http://127.0.0.1',
      'http://0x7f.1/', // iný zápis 127.0.0.1 – URL parser ho normalizuje
      'http://10.0.0.5',
      'http://172.20.1.1',
      'http://192.168.1.1/admin',
      'http://169.254.169.254/latest/meta-data', // cloud metadata
      'http://[::1]/',
      'http://[fd00::1]/',
    ]) {
      assert.ok(checkTargetUrl(url, opts), `mal som zamietnuť ${url}`);
    }
  });

  test('zamietne meno a heslo v adrese', () => {
    assert.match(checkTargetUrl('https://google.com@phishing.example', opts) ?? '', /meno/);
    assert.match(checkTargetUrl('https://user:heslo@example.com', opts) ?? '', /meno/);
  });

  test('zamietne odkaz na samého seba', () => {
    assert.match(checkTargetUrl('http://sho.rt/abc123', opts) ?? '', /späť/);
  });

  test('zamietne príliš dlhú adresu', () => {
    assert.ok(checkTargetUrl(`https://example.com/${'a'.repeat(MAX_URL_LENGTH)}`, opts));
  });
});
