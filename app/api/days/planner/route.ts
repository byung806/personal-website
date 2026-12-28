import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

function respond(body: unknown, status = 200) {
  return NextResponse.json(body, {status, headers: { 'Cache-Control': 'private, no-store' }});
}

function authorized(request: Request) {
  return !!process.env.DAYS_KEY && request.headers.get('x-days-key') === process.env.DAYS_KEY;
}

export async function GET(request: Request) {
  if (!authorized(request)) return respond({error: 'Unauthorized'}, 401);
  const current = await prisma.daysPlanner.findUnique({ where: { id: 1 } });
  return respond(current ?? {revision: 0, data: null});
}

export async function PUT(request: Request) {
  if (!authorized(request)) return respond({error: 'Unauthorized'}, 401);
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > 2000000) return respond({error:'Too large'}, 413);
  const { data, revision } = await new Response(raw).json().catch(() => null) ?? {};
  if (!Number.isSafeInteger(revision) || revision < 0 || !Array.isArray(data?.habits)
    || !Array.isArray(data.books) || !data.days || !data.agenda || typeof data.name !== 'string') {
    return respond({error: 'Invalid planner'}, 400);
  }
  const result = revision === 0
    ? await prisma.daysPlanner.createMany({data: [{id: 1, revision: 1, data}], skipDuplicates: true})
    : await prisma.daysPlanner.updateMany({where:{id: 1, revision}, data: {data, revision: {increment: 1}}});
  return result.count ? respond({revision: revision + 1}) : respond({error:'Another tab updated this planner'},409);
}
