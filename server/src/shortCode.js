import { randomInt } from 'node:crypto';

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

// 💡 node:crypto namiesto Math.random(): kryptograficky bezpečná náhoda,
// takže kódy sa nedajú uhádnuť z predchádzajúcich. 62^6 ≈ 56 miliárd kombinácií.
export function generateCode(length = 6) {
  let code = '';
  for (let i = 0; i < length; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

// Kódy, ktoré by kolidovali s cestami samotnej aplikácie.
export const RESERVED_CODES = new Set(['api', 'assets', 'index.html', 'favicon.svg']);

// Tvar každého kódu, ktorý sa môže v systéme vyskytnúť (vygenerovaný aj vlastný alias).
export const CODE_PATTERN = /^[a-zA-Z0-9_-]{3,32}$/;
