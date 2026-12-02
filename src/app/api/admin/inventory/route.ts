import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import type { Database } from '@/lib/supabase/types'

export const dynamic = 'force-dynamic'

type InventoryUpdate = Partial<
  Pick<Database['public']['Tables']['inventory']['Row'], 'price' | 'stock'>
>

export async function PATCH(request: NextRequest) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { error: 'Invalid request' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    )
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json(
      { error: 'Invalid request' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    )
  }

  const payload = body as Record<string, unknown>
  const id = typeof payload.id === 'string' ? payload.id.trim() : ''
  if (!id) {
    return NextResponse.json(
      { error: 'A valid inventory id is required' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    )
  }

  const updates: InventoryUpdate = {}

  if (Object.prototype.hasOwnProperty.call(payload, 'price')) {
    if (
      typeof payload.price !== 'number' ||
      !Number.isFinite(payload.price) ||
      payload.price < 0
    ) {
      return NextResponse.json(
        { error: 'Price must be a finite non-negative number' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      )
    }
    updates.price = payload.price
  }

  if (Object.prototype.hasOwnProperty.call(payload, 'stock')) {
    if (
      typeof payload.stock !== 'number' ||
      !Number.isSafeInteger(payload.stock) ||
      payload.stock < 0
    ) {
      return NextResponse.json(
        { error: 'Stock must be a non-negative integer' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      )
    }
    updates.stock = payload.stock
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: 'No supported inventory fields were supplied' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    )
  }

  const { data, error } = await supabaseAdmin
    .from('inventory')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single()

  if (error) {
    return NextResponse.json(
      { error: 'Unable to update inventory' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    )
  }

  return NextResponse.json(
    data,
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
