import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

export async function GET() {
  const [ordersResult, inventoryResult] = await Promise.all([
    supabaseAdmin
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false }),
    supabaseAdmin
      .from('inventory')
      .select('*')
      .order('created_at', { ascending: false }),
  ])

  if (ordersResult.error || inventoryResult.error) {
    return NextResponse.json(
      { error: 'Unable to load dashboard data' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    )
  }

  const inventory = inventoryResult.data ?? []
  const categories = Array.from(
    new Set(
      inventory
        .map((item) => item.category)
        .filter((category): category is string => typeof category === 'string')
    )
  ).sort((left, right) => left.localeCompare(right))

  return NextResponse.json(
    {
      orders: ordersResult.data ?? [],
      inventory,
      categories,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
