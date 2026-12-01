import { NextResponse } from 'next/server'
import { prisma, userFrom } from '../../../lib/server'

export const dynamic = 'force-dynamic'
const err = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s })
const DEF = { goal: { car: 'My future car', img: '', target: 50000, cur: 'TND', monthly: 1000 }, tx: [], theme: 'auto', mode: 'planned', avatar: '🚗' }

export async function GET(req: Request) {
  const u = await userFrom(req)
  if (!u) return err('Unauthorized', 401)
  const [g, p] = await Promise.all([
    prisma.savingsGoal.findUnique({ where: { userId: u.id }, include: { transactions: true } }),
    prisma.userPreferences.findUnique({ where: { userId: u.id } }),
  ])
  if (!g) return NextResponse.json(DEF)
  return NextResponse.json({
    goal: { car: g.carName, img: g.carImage, target: Number(g.targetAmount), cur: g.currency, monthly: Number(g.monthlyTarget) },
    tx: g.transactions.map(t => ({ id: t.id, amount: Number(t.amount), type: t.type, date: t.date.toISOString().slice(0, 10), description: t.description, created: t.createdAt.toISOString() })),
    theme: p?.theme ?? 'auto', mode: p?.forecastMode ?? 'planned', avatar: p?.avatar ?? '🚗',
  })
}

// Replaces the user's whole state after validating it server-side.
export async function PUT(req: Request) {
  const u = await userFrom(req)
  if (!u) return err('Unauthorized', 401)
  const s: any = await req.json().catch(() => null)
  const g = s?.goal, tx: any[] = s?.tx
  if (!g || !Array.isArray(tx) || !(Number(g.target) > 0) || tx.length > 20000) return err('Invalid goal')
  if (typeof g.img === 'string' && g.img.length > 400000) return err('Image too large')
  const rows = [...tx].sort((a, c) => String(a.date).localeCompare(String(c.date)) || String(a.created).localeCompare(String(c.created)))
  let bal = 0
  for (const t of rows) {
    const ok = Number(t.amount) > 0 && ['deposit', 'withdraw'].includes(t.type) && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && !isNaN(+new Date(t.date))
    if (!ok) return err('Invalid transaction')
    bal += t.type === 'deposit' ? Number(t.amount) : -Number(t.amount)
    if (bal < -1e-9) return err('A withdrawal cannot exceed the available balance')
  }
  await prisma.$transaction(async db => {
    await db.user.upsert({ where: { id: u.id }, update: { email: u.email }, create: { id: u.id, email: u.email } })
    const gd = { carName: String(g.car || 'My car').slice(0, 80), carImage: String(g.img || ''), targetAmount: Number(g.target), currency: String(g.cur || 'TND').slice(0, 5), monthlyTarget: Math.max(0, Number(g.monthly) || 0) }
    const goal = await db.savingsGoal.upsert({ where: { userId: u.id }, update: gd, create: { userId: u.id, ...gd } })
    const pd = { theme: String(s.theme || 'auto').slice(0, 10), avatar: String(s.avatar || '🚗').slice(0, 8), forecastMode: s.mode === 'actual' ? 'actual' : 'planned' }
    await db.userPreferences.upsert({ where: { userId: u.id }, update: pd, create: { userId: u.id, ...pd } })
    await db.transaction.deleteMany({ where: { goalId: goal.id } })
    await db.transaction.createMany({ data: rows.map(t => ({ goalId: goal.id, amount: Number(t.amount), type: t.type, description: String(t.description || '').slice(0, 120), date: new Date(t.date), createdAt: isNaN(+new Date(t.created)) ? new Date() : new Date(t.created) })) })
  })
  return NextResponse.json({ ok: true })
}
