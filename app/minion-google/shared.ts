export const backend = process.env.MINION_API_URL || 'https://jolly-emptier-reliance.ngrok-free.dev';

const privateHeaders = {
  'Cache-Control': 'no-store, private',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

export function page(title: string, message: string, status = 200) {
  const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title><style>body{font:17px/1.5 -apple-system,system-ui,sans-serif;max-width:28rem;margin:18vh auto;padding:0 1.5rem;color:#222}h1{font-size:1.4rem}</style>
</head><body><h1>${escape(title)}</h1><p>${escape(message)}</p></body></html>`;
  return new Response(html, {
    status,
    headers: { ...privateHeaders, 'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'" },
  });
}

export async function relay(path: string, params: URLSearchParams) {
  const url = new URL(path, backend);
  params.forEach((value, key) => url.searchParams.set(key, value));
  const response = await fetch(url, {
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000),
    headers: { 'ngrok-skip-browser-warning': 'true' },
  });
  const body = await response.json().catch(() => ({}));
  return { ok: response.ok, body: body as { location?: string; ok?: boolean; error?: string } };
}
