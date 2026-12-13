const MAGIC_BYTE_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

export function requiresMagicByteValidation(mimeType: string): boolean {
  return MAGIC_BYTE_MIME_TYPES.has(String(mimeType || '').trim().toLowerCase());
}

export function decodeBase64MagicBytes(value: string): Uint8Array | null {
  const normalized = String(value || '').trim();
  if (!normalized || normalized.length > 128 || !/^[A-Za-z0-9+/=]+$/.test(normalized)) {
    return null;
  }
  try {
    const raw = typeof Buffer !== 'undefined'
      ? Buffer.from(normalized, 'base64')
      : Uint8Array.from(atob(normalized), (ch) => ch.charCodeAt(0));
    if (raw.length === 0) return null;
    return new Uint8Array(raw);
  } catch {
    return null;
  }
}

export function hasValidFileMagicBytes(mimeType: string, bytes: Uint8Array | Buffer): boolean {
  const mime = String(mimeType || '').trim().toLowerCase();
  if (!requiresMagicByteValidation(mime)) return true;
  if (!bytes || bytes.length === 0) return false;

  if (mime === 'application/pdf') {
    // Allow minor leading whitespace/BOM before %PDF- in edge PDFs up to first 16 bytes
    const limit = Math.min(bytes.length, 16);
    for (let i = 0; i <= limit - 5; i += 1) {
      if (
        bytes[i] === 0x25 &&
        bytes[i + 1] === 0x50 &&
        bytes[i + 2] === 0x44 &&
        bytes[i + 3] === 0x46 &&
        bytes[i + 4] === 0x2d
      ) {
        return true;
      }
    }
    return false;
  }

  if (mime === 'image/png') {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }

  if (mime === 'image/jpeg') {
    return (
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    );
  }

  if (mime === 'image/webp') {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }

  return false;
}
