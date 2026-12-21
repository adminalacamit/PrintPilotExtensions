export function isPdfUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.pathname.toLowerCase().endsWith('.pdf');
  } catch {
    return /\.pdf($|[?#])/i.test(url);
  }
}

export function isDownloadableHttpUrl(url: string | undefined): boolean {
  if (!url) return false;
  return url.startsWith('http://') || url.startsWith('https://');
}

export function pdfAction(connected: boolean, autoSend: boolean) {
  if (!connected) return 'install';
  return autoSend ? 'send' : 'consent';
}
