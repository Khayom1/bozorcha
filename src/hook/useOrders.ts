// Dashboard orders are fetched through the authenticated server API.
import { useAdminData } from './useAdminData'

export function useOrders() {
  const { data, isLoading } = useAdminData()
  return { orders: data?.orders, isLoading }
}
