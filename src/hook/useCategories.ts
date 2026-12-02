// Category data is derived server-side from the protected inventory query.
import { useAdminData } from './useAdminData'

export function useCategories() {
  const { data, isLoading } = useAdminData()
  return { data: data?.categories, isLoading }
}
