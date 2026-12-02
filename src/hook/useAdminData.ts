'use client'

import { useQuery } from '@tanstack/react-query'
import type { Database } from '@/lib/supabase/types'

type Order = Database['public']['Tables']['orders']['Row']
type Inventory = Database['public']['Tables']['inventory']['Row']

export type AdminDashboardData = {
  orders: Order[]
  inventory: Inventory[]
  categories: string[]
}

export function useAdminData() {
  return useQuery<AdminDashboardData>({
    queryKey: ['admin-data'],
    queryFn: async () => {
      const response = await fetch('/api/admin/data', { cache: 'no-store' })
      if (!response.ok) {
        throw new Error('Unable to load dashboard data')
      }
      return (await response.json()) as AdminDashboardData
    },
    refetchInterval: 30_000,
  })
}
