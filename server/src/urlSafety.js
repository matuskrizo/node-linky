// Kontroly cieľovej adresy nad rámec "je to platná URL".
//
// 💡 V praxi: skracovače sa často zneužívajú na phishing – krátky odkaz skryje, kam naozaj vedie.
// Preto nepovolíme odkazy, ktoré:
//  - mieria do lokálnej/súkromnej siete (napr. http://192.168.0.1 = admin rozhranie routera obete),
//  - obsahujú meno a heslo (https://user:heslo@...) – únik údajov a klamlivé adresy typu https://google.com@zly.sk,
//  - vedú späť na tento skracovač (nekonečné presmerovanie),
//  - sú absurdne dlhé.

export const MAX_URL_LENGTH = 2048;

const BLOCKED_HOST_SUFFIXES = ['.localhost', '.local', '.internal', '.lan', '.home.arpa'];

/**
 * @returns {string | null} dôvod zamietnutia, alebo null ak je adresa v poriadku
 */
export function checkTargetUrl(rawUrl, { selfHost } = {}) {
  if (rawUrl.length > MAX_URL_LENGTH) return `Adresa je príliš dlhá (max. ${MAX_URL_LENGTH} znakov)`;

  // Parser URL z Node (WHATWG) adresu normalizuje: http://0x7f.1/ → hostname "127.0.0.1",
  // takže triky so zápisom IP adresy neprejdú.
  const url = new URL(rawUrl);
  const host = url.hostname.toLowerCase();

  if (url.username || url.password) return 'Adresa nesmie obsahovať meno ani heslo';
  if (selfHost && url.host.toLowerCase() === selfHost.toLowerCase()) {
    return 'Odkaz nemôže viesť späť na tento skracovač';
  }
  if (host === 'localhost' || BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s))) {
    return 'Odkazy na lokálne adresy nie sú povolené';
  }
  if (isPrivateIp(host)) return 'Odkazy na súkromné IP adresy nie sú povolené';

  return null;
}

function isPrivateIp(host) {
  const v4 = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return (
      a === 0 || // "this network"
      a === 10 || // súkromná sieť
      a === 127 || // loopback
      (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
      (a === 169 && b === 254) || // link-local (aj cloud metadata 169.254.169.254!)
      (a === 172 && b >= 16 && b <= 31) || // súkromná sieť
      (a === 192 && b === 168) || // domáce siete
      a >= 224 // multicast a rezervované
    );
  }

  if (host.startsWith('[')) {
    const v6 = host.slice(1, -1);
    return (
      v6 === '::' ||
      v6 === '::1' ||
      /^f[cd]/.test(v6) || // unique local (fc00::/7)
      /^fe[89ab]/.test(v6) || // link-local (fe80::/10)
      v6.startsWith('::ffff:') // IPv4 zabalená v IPv6 – radšej zamietnuť
    );
  }

  return false;
}
