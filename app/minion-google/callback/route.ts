import { NextRequest } from 'next/server';
import { page, relay } from '../shared';

export const dynamic = 'force-dynamic';

// Google returns here after consent; the code goes to Minion and never stays on this site.
export async function GET(request: NextRequest) {
  const incoming = request.nextUrl.searchParams;
  const params = new URLSearchParams();
  for (const key of ['state', 'code', 'error']) {
    const value = incoming.get(key);
    if (value) params.set(key, value);
  }
  try {
    const { ok, body } = await relay('/google-repair/callback', params);
    if (ok && body.ok) return page('All fixed', 'Minion is verifying the connection and will text you.');
    return page('Could not reconnect Google', body.error || 'Google did not approve the connection.', 400);
  } catch {
    return page('Could not reconnect Google', 'Minion is temporarily unreachable. Open the link Minion texted you again.', 502);
  }
}
