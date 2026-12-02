/**
 * Build calendar-aligned sales buckets for the dashboard.
 *
 * @param {Array<{created_at: string, total_amount: number}>} orders
 * @param {'day' | 'week' | 'month' | 'year'} period
 * @param {Date} [now]
 * @returns {Array<{name: string, revenue: number, previous: number}>}
 */
function startOfDay(date) {
  const result = new Date(date)
  result.setHours(0, 0, 0, 0)
  return result
}

function addDays(date, amount) {
  const result = new Date(date)
  result.setDate(result.getDate() + amount)
  return result
}

function sumOrdersInRange(orders, start, end) {
  const startTime = start.getTime()
  const endTime = end.getTime()

  return orders.reduce((sum, order) => {
    const timestamp = Date.parse(order.created_at)
    const amount = Number(order.total_amount)

    if (
      !Number.isFinite(timestamp) ||
      !Number.isFinite(amount) ||
      timestamp < startTime ||
      timestamp >= endTime
    ) {
      return sum
    }

    return sum + amount
  }, 0)
}

export function buildSalesChartData(orders, period, now = new Date()) {
  if (!Array.isArray(orders)) {
    throw new TypeError('Orders must be an array.')
  }

  const referenceDate = new Date(now)
  if (!Number.isFinite(referenceDate.getTime())) {
    throw new RangeError('A valid reference date is required.')
  }

  if (period === 'day') {
    const today = startOfDay(referenceDate)
    const yesterday = addDays(today, -1)

    return Array.from({ length: 24 }, (_, hour) => {
      const currentStart = new Date(today)
      currentStart.setHours(hour)
      const currentEnd = new Date(today)
      currentEnd.setHours(hour + 1)

      const previousStart = new Date(yesterday)
      previousStart.setHours(hour)
      const previousEnd = new Date(yesterday)
      previousEnd.setHours(hour + 1)

      return {
        name: `${String(hour).padStart(2, '0')}:00`,
        revenue: sumOrdersInRange(orders, currentStart, currentEnd),
        previous: sumOrdersInRange(orders, previousStart, previousEnd),
      }
    })
  }

  if (period === 'week') {
    const mondayOffset = (referenceDate.getDay() + 6) % 7
    const currentWeekStart = addDays(startOfDay(referenceDate), -mondayOffset)
    const previousWeekStart = addDays(currentWeekStart, -7)
    const weekdays = ['Душ', 'Сеш', 'Чор', 'Пан', 'Ҷум', 'Шан', 'Якш']

    return weekdays.map((name, index) => {
      const currentStart = addDays(currentWeekStart, index)
      const currentEnd = addDays(currentStart, 1)
      const previousStart = addDays(previousWeekStart, index)
      const previousEnd = addDays(previousStart, 1)

      return {
        name,
        revenue: sumOrdersInRange(orders, currentStart, currentEnd),
        previous: sumOrdersInRange(orders, previousStart, previousEnd),
      }
    })
  }

  if (period === 'month') {
    const year = referenceDate.getFullYear()
    const month = referenceDate.getMonth()
    const currentDays = new Date(year, month + 1, 0).getDate()
    const previousYear = month === 0 ? year - 1 : year
    const previousMonth = (month + 11) % 12
    const previousDays = new Date(previousYear, previousMonth + 1, 0).getDate()

    return Array.from({ length: currentDays }, (_, index) => {
      const day = index + 1
      const currentStart = new Date(year, month, day)
      const currentEnd = new Date(year, month, day + 1)
      const previousStart = new Date(previousYear, previousMonth, day)
      const previousEnd = new Date(previousYear, previousMonth, day + 1)

      return {
        name: String(day).padStart(2, '0'),
        revenue: sumOrdersInRange(orders, currentStart, currentEnd),
        previous: day <= previousDays
          ? sumOrdersInRange(orders, previousStart, previousEnd)
          : 0,
      }
    })
  }

  if (period === 'year') {
    const year = referenceDate.getFullYear()
    const months = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек']

    return months.map((name, month) => ({
      name,
      revenue: sumOrdersInRange(
        orders,
        new Date(year, month, 1),
        new Date(year, month + 1, 1)
      ),
      previous: sumOrdersInRange(
        orders,
        new Date(year - 1, month, 1),
        new Date(year - 1, month + 1, 1)
      ),
    }))
  }

  throw new RangeError('Period must be day, week, month or year.')
}
