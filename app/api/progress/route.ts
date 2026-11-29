import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { progress } from '@/lib/db/schema'
import { eq, sql } from 'drizzle-orm'

const MAX_BYTES = 2_000_000

async function getUserId(req: Request) {
  const session = await auth.api.getSession({ headers: req.headers })
  return session?.user?.id ?? null
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

export async function GET(req: Request) {
  const userId = await getUserId(req)
  if (!userId) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const rows = await db
    .select({ data: progress.data, updatedAt: progress.updatedAt })
    .from(progress)
    .where(eq(progress.userId, userId))
    .limit(1)

  return Response.json(rows[0] ?? { data: null })
}

export async function PUT(req: Request) {
  const userId = await getUserId(req)
  if (!userId) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const raw = await req.text()
  if (raw.length > MAX_BYTES) {
    return Response.json({ error: 'Progress too large' }, { status: 413 })
  }

  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  if (!isRecord(body) || !isRecord(body.att) || !isRecord(body.X) || !isRecord(body.CK)) {
    return Response.json({ error: 'Invalid progress shape' }, { status: 400 })
  }

  const data = { att: body.att, X: body.X, CK: body.CK }

  await db
    .insert(progress)
    .values({ userId, data })
    .onConflictDoUpdate({
      target: progress.userId,
      set: { data, updatedAt: sql`now()` },
    })

  return Response.json({ ok: true })
}
