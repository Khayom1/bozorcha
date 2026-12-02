// Inventory reads and writes stay behind the authenticated server API.
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { Database } from '@/lib/supabase/types'
import { useAdminData } from './useAdminData'

type Inventory = Database['public']['Tables']['inventory']['Row']

export function useInventory() {
  const queryClient = useQueryClient()
  const { data, isLoading } = useAdminData()

  const updateInventory = useMutation({
    mutationFn: async ({
      id,
      ...updates
    }: Partial<Inventory> & { id: string }) => {
      const response = await fetch('/api/admin/inventory', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...updates }),
      })

      if (!response.ok) {
        throw new Error('Unable to update inventory')
      }

      return (await response.json()) as Inventory
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-data'] })
    },
  })

  return {
    inventory: data?.inventory,
    isLoading,
    updateInventory: updateInventory.mutate,
  }
}
