import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 45;
const backend = process.env.MINION_API_URL || 'https://jolly-emptier-reliance.ngrok-free.dev';
const privateHeaders = { 'Cache-Control': 'no-store, private', 'X-Content-Type-Options': 'nosniff' };

async function proxy(request: NextRequest, { params }: { params: { action: string } }) {
  const action = params.action;
  const readable = ['messages', 'activity', 'overview', 'browser-shot', 'updates'];
  const writable = ['login', 'logout', 'messages'];
  if (!(request.method === 'GET' ? readable : writable).includes(action)) {
    return NextResponse.json({ error: 'Not found.' }, { status: 404, headers: privateHeaders });
  }
  if (request.method === 'POST' && !['https://bryan-yung.com', 'https://www.bryan-yung.com',
    ...(process.env.NODE_ENV === 'development' ? ['http://localhost:3000', 'http://localhost:3008'] : [])].includes(request.headers.get('origin') || '')) {
    return NextResponse.json({ error: 'Request origin is not allowed.' }, { status: 403, headers: privateHeaders });
  }
  try {
    const body = request.method === 'POST' ? await request.text() : undefined;
    if (body && Buffer.byteLength(body) > 20000) {
      return NextResponse.json({ error: 'Message is too large.' }, { status: 413, headers: privateHeaders });
    }
    const url = new URL(`/dashboard/${action}`, backend);
    if (action === 'activity') ['job', 'run'].forEach(key => {
      const value = request.nextUrl.searchParams.get(key);
      if (value) url.searchParams.set(key, value);
    });
    if (action === 'overview' && request.nextUrl.searchParams.get('goal')) url.searchParams.set('goal', request.nextUrl.searchParams.get('goal')!);
    if (action === 'browser-shot') ['profile', 'tab'].forEach(k => url.searchParams.set(k, request.nextUrl.searchParams.get(k) || ''));
    if (action === 'messages') url.searchParams.set('after', request.nextUrl.searchParams.get('after') || '0');
    const session = request.cookies.get('minion_session')?.value;
    const cursor = action === 'updates' ? request.headers.get('last-event-id') : null;
    const response = await fetch(url, {
      method: request.method, body, cache: 'no-store', redirect: 'error',
      signal: action === 'updates' ? request.signal : AbortSignal.timeout(12000),
      headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true',
        'Origin': request.headers.get('origin') || 'https://bryan-yung.com',
        'X-Minion-IP': request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown',
        ...(session ? { Cookie: `minion_session=${session}` } : {}),
        ...(cursor ? { 'Last-Event-ID': cursor } : {}) },
    });
    if (action === 'updates' && response.ok) {
      return new NextResponse(response.body, { headers: { ...privateHeaders, 'Content-Type': 'text/event-stream',
        'X-Accel-Buffering': 'no' } });
    }
    if (action === 'browser-shot' && response.ok) {
      return new NextResponse(await response.arrayBuffer(), { status: 200, headers: { ...privateHeaders, 'Content-Type': 'image/png' } });
    }
    const result = NextResponse.json(await response.json(), { status: response.status, headers: privateHeaders });
    const cookie = response.headers.get('set-cookie');
    if (cookie) result.headers.set('set-cookie', cookie);
    return result;
  } catch {
    return NextResponse.json({ error: 'Minion is unreachable. Your message may still have arrived; retrying is safe.' },
      { status: 502, headers: privateHeaders });
  }
}

export const GET = proxy;
export const POST = proxy;
