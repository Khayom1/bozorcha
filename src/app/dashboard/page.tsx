'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { StatsCards } from '@/components/dashboard/StatsCards'
import { SalesChart } from '@/components/dashboard/SalesChart'
import { InventoryTable } from '@/components/dashboard/InventoryTable'

export default function DashboardPage() {
  const router = useRouter()
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  const handleLogout = async () => {
    setIsLoggingOut(true)
    try {
      await fetch('/api/login', { method: 'DELETE' })
    } finally {
      router.replace('/login')
      router.refresh()
    }
  }

  return (
    <main className="min-h-screen bg-[#020617] p-8">
      <div className="max-w-[1920px] mx-auto">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
              Бозорча
            </h1>
            <p className="text-white/40 mt-1">Панели идоракунӣ</p>
          </div>

          <div className="flex items-center gap-4">
            <div className="glass px-4 py-2 rounded-lg">
              <span className="text-sm text-white/60">
                {(new Date()).toLocaleDateString('tg-TJ', {
                  weekday: 'long',
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </span>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="glass rounded-lg px-4 py-2 text-sm text-white/80 hover:bg-white/10 disabled:opacity-50"
            >
              {isLoggingOut ? 'Баромадан...' : 'Баромадан'}
            </button>
          </div>
        </div>

        <StatsCards />

        <div className="mt-8">
          <SalesChart />
        </div>

        <div className="mt-8">
          <InventoryTable />
        </div>
      </div>
    </main>
  )
}
