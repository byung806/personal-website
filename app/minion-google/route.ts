import { NextRequest } from 'next/server';
import { page, relay } from './shared';

export const dynamic = 'force-dynamic';

// Minion texts this link when a Google connection needs re-approval.
export async function GET(request: NextRequest) {
  const repair = request.nextUrl.searchParams.get('repair') || '';
  if (!/^[A-Za-z0-9_-]{32}$/.test(repair)) return page('Link unavailable', 'This Google link is unavailable.', 404);
  try {
    const { ok, body } = await relay('/google-repair/connect', new URLSearchParams({ repair }));
    if (ok && body.location?.startsWith('https://accounts.google.com/')) {
      return new Response(null, { status: 302, headers: { Location: body.location, 'Cache-Control': 'no-store' } });
    }
    return page('Link unavailable', body.error || 'This Google link is expired or already used.', 400);
  } catch {
    return page('Minion is waking up', 'Minion is temporarily unreachable. Reload this page in a minute.', 502);
  }
}
