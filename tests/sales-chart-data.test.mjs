import assert from 'node:assert/strict'
import test from 'node:test'
import { buildSalesChartData } from '../src/lib/sales-chart-data.js'

const order = (date, total_amount) => ({
  created_at: date.toISOString(),
  total_amount,
})

test('day period compares each hour with the same hour yesterday', () => {
  const now = new Date(2026, 11, 2, 12, 30)
  const orders = [
    order(new Date(2026, 11, 2, 9, 15), 100),
    order(new Date(2026, 11, 1, 9, 45), 40),
    order(new Date(2026, 11, 1, 10, 5), 10),
  ]

  const data = buildSalesChartData(orders, 'day', now)

  assert.equal(data.length, 24)
  assert.deepEqual(data[9], { name: '09:00', revenue: 100, previous: 40 })
  assert.equal(data[10].previous, 10)
})

test('week period uses complete Monday-to-Sunday calendar weeks across month boundaries', () => {
  const now = new Date(2026, 0, 7, 12)
  const orders = [
    order(new Date(2026, 0, 5, 10), 120),
    order(new Date(2025, 11, 29, 10), 60),
    order(new Date(2026, 0, 1, 10), 30),
  ]

  const data = buildSalesChartData(orders, 'week', now)

  assert.equal(data.length, 7)
  assert.deepEqual(data[0], { name: 'Душ', revenue: 120, previous: 60 })
  assert.equal(data[3].previous, 30)
})

test('month period compares matching day numbers and handles shorter previous months', () => {
  const now = new Date(2026, 2, 15, 12)
  const orders = [
    order(new Date(2026, 2, 1, 9), 100),
    order(new Date(2026, 2, 31, 9), 300),
    order(new Date(2026, 1, 1, 9), 40),
    order(new Date(2026, 1, 28, 9), 80),
  ]

  const data = buildSalesChartData(orders, 'month', now)

  assert.equal(data.length, 31)
  assert.deepEqual(data[0], { name: '01', revenue: 100, previous: 40 })
  assert.equal(data[27].previous, 80)
  assert.equal(data[30].previous, 0)
})

test('year period compares the same calendar month in the previous year', () => {
  const now = new Date(2026, 5, 15, 12)
  const orders = [
    order(new Date(2026, 2, 3, 10), 150),
    order(new Date(2025, 2, 3, 10), 90),
    order(new Date(2025, 11, 3, 10), 50),
  ]

  const data = buildSalesChartData(orders, 'year', now)

  assert.equal(data.length, 12)
  assert.deepEqual(data[2], { name: 'Мар', revenue: 150, previous: 90 })
  assert.equal(data[11].previous, 50)
})

test('invalid timestamps and non-finite amounts are ignored', () => {
  const now = new Date(2026, 11, 2, 12)
  const orders = [
    order(new Date(2026, 11, 2, 8), 20),
    { created_at: 'not-a-date', total_amount: 999 },
    { created_at: new Date(2026, 11, 2, 8).toISOString(), total_amount: Number.NaN },
  ]

  const data = buildSalesChartData(orders, 'day', now)

  assert.equal(data[8].revenue, 20)
})

test('rejects unknown periods and invalid reference dates', () => {
  assert.throws(() => buildSalesChartData([], 'quarter', new Date()), /Period must be/)
  assert.throws(() => buildSalesChartData([], 'day', new Date('invalid')), /valid reference date/)
})
