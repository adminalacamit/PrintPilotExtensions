export function sanitizeDownloadDirectory(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/\\/g, '/')
    .replace(/[^a-zA-Z0-9_\-/]/g, '')
    .split('/')
    .filter((segment) => segment.length > 0 && segment !== '.' && segment !== '..')
    .join('/')
    .slice(0, 120);
}

export function buildDownloadPath(filename: string, directory?: string): string {
  const cleanDir = sanitizeDownloadDirectory(directory ?? '');
  return cleanDir ? `${cleanDir}/${filename}` : filename;
}

export function buildCaptureFilename(
  url: string,
  title: string,
  capturedAtIso: string,
  extension: 'pdf' | 'png' | 'jpg',
): string {
  let hostPart = '';
  try {
    const parsed = new URL(url);
    hostPart = parsed.hostname.replace(/^www\./, '');
    if (!hostPart && parsed.protocol === 'file:') {
      const leaf = decodeURIComponent(parsed.pathname.split('/').pop() || '');
      hostPart = leaf.replace(/\.[^.]+$/, '');
    }
  } catch {
    hostPart = '';
  }

  if (!hostPart) {
    hostPart = title || 'webpage';
  }

  const slug = hostPart
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'webpage';

  const d = new Date(capturedAtIso);
  const stamp = Number.isNaN(d.getTime())
    ? 'capture'
    : [
        d.getFullYear(),
        String(d.getMonth() + 1).padStart(2, '0'),
        String(d.getDate()).padStart(2, '0'),
        '-',
        String(d.getHours()).padStart(2, '0'),
        String(d.getMinutes()).padStart(2, '0'),
      ].join('');

  return `${slug}-${stamp}.${extension}`;
}
