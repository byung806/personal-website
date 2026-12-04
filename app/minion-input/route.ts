import { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

const backend = process.env.MINION_API_URL || 'https://jolly-emptier-reliance.ngrok-free.dev';
const maxBody = 8192;
const privateHeaders = {
  'Cache-Control': 'no-store, private',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

function error(message: string, status: number) {
  return Response.json({ error: message }, { status, headers: privateHeaders });
}

async function proxy(request: NextRequest) {
  const headers: Record<string, string> = { 'ngrok-skip-browser-warning': 'true' };
  let body: string | undefined;
  if (request.method === 'POST') {
    const origin = request.headers.get('origin') || '';
    const authorization = request.headers.get('authorization') || '';
    if (origin !== 'https://bryan-yung.com' && origin !== 'https://www.bryan-yung.com') {
      return error('Request origin is not allowed.', 403);
    }
    if (!/^Bearer [A-Za-z0-9_-]{43}$/.test(authorization)) {
      return error('This link is unavailable.', 404);
    }
    if (Number(request.headers.get('content-length')) > maxBody) {
      return error('Invalid submission.', 413);
    }
    body = await request.text();
    if (Buffer.byteLength(body) > maxBody) return error('Invalid submission.', 413);
    Object.assign(headers, { 'Content-Type': 'application/json', Origin: origin, Authorization: authorization });
  }
  try {
    const result = await fetch(new URL('/private-input', backend), {
      method: request.method, body, headers, cache: 'no-store', redirect: 'error',
      signal: AbortSignal.timeout(12000),
    });
    const contentType = result.headers.get('content-type') || '';
    const csp = result.headers.get('content-security-policy');
    if (!csp || (request.method === 'GET' && !contentType.startsWith('text/html'))
      || (request.method === 'POST' && !contentType.startsWith('application/json'))) {
      return error('The sign-in page is unavailable.', 503);
    }
    return new Response(result.body, {
      status: result.status,
      headers: { ...privateHeaders, 'Content-Type': contentType, 'Content-Security-Policy': csp },
    });
  } catch {
    return error('Minion is temporarily unreachable. You can retry this link.', 502);
  }
}

export const GET = proxy;
export const POST = proxy;
