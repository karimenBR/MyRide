import { PrismaClient } from '@prisma/client'
import { createClient } from '@supabase/supabase-js'

const g = globalThis as unknown as { prisma?: PrismaClient }
export const prisma = g.prisma ?? new PrismaClient()
if (process.env.NODE_ENV !== 'production') g.prisma = prisma

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)

export async function userFrom(req: Request) {
  const token = req.headers.get('authorization')?.slice(7)
  if (!token) return null
  const { data } = await sb.auth.getUser(token)
  return data.user ? { id: data.user.id, email: data.user.email ?? '' } : null
}
