import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

function csvCell(value: unknown) {
  const raw = String(value ?? '')
  const safe = /^[\t\r\n ]*[=+\-@]/.test(raw) ? `'${raw}` : raw
  return `"${safe.replace(/"/g, '""')}"`
}

export async function GET() {
  const { data: inventory, error } = await supabaseAdmin
    .from('inventory')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) {
    return NextResponse.json(
      { error: 'Unable to export inventory' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    )
  }

  const headers = ['ID', 'Ном', 'Нарх', 'Захира', 'Категория', 'Статус', 'Сана']
  const rows = (inventory ?? []).map((item) => [
    item.id,
    item.name,
    item.price,
    item.stock,
    item.category,
    item.status,
    new Date(item.created_at).toLocaleDateString('tg-TJ'),
  ])

  const csv = [
    headers.map(csvCell).join(','),
    ...rows.map((row) => row.map(csvCell).join(',')),
  ].join('\r\n')

  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="inventory.csv"',
      'Cache-Control': 'no-store',
    },
  })
}
