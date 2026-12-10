const utf8 = new TextDecoder('utf-8', { fatal: true });

/**
 * Meta's exports write UTF-8 bytes as if each byte were its own character
 * ("cafÃ©" instead of "café", "ð\u009f\u0098\u0082" instead of an emoji).
 * Re-read such strings as UTF-8. Strings that are already correct are left alone:
 * either they hold characters above U+00FF, or their bytes are not valid UTF-8.
 */
export function fixText(s: string): string {
  let suspicious = false;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c > 0xff) return s;
    if (c >= 0x80) suspicious = true;
  }
  if (!suspicious) return s;
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  try {
    return utf8.decode(bytes);
  } catch {
    return s;
  }
}

/** JSON.parse that repairs Meta's text encoding on every string. */
export function parseExportJson(text: string): unknown {
  return JSON.parse(text, (_key, value) => (typeof value === 'string' ? fixText(value) : value));
}

/** The reverse of fixText, used to build realistic sample data and tests. */
export function toMetaEncoding(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let out = '';
  for (const b of bytes) out += String.fromCharCode(b);
  return out;
}
