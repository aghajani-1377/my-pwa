const jalaliPartsFormatter = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
})

const jalaliMonthFormatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  year: 'numeric',
  month: 'long',
})

const persianDayFormatter = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 })
const weekdayFormatter = new Intl.DateTimeFormat('fa-IR', { weekday: 'short' })

export interface JalaliCalendarDay {
  date: Date
  isoDate: string
  dayNumber: number
  label: string
}

export function parseIsoDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day, 12, 0, 0, 0)
}

export function toIsoDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getJalaliParts(date: Date): { year: number; month: number; day: number } {
  const parts = jalaliPartsFormatter.formatToParts(date)
  const read = (type: 'year' | 'month' | 'day') => Number(parts.find((part) => part.type === type)?.value ?? 0)
  return { year: read('year'), month: read('month'), day: read('day') }
}

function getJalaliMonthStart(referenceDate: Date): Date {
  const cursor = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate(), 12)
  for (let offset = 0; offset < 32; offset += 1) {
    if (getJalaliParts(cursor).day === 1) return cursor
    cursor.setDate(cursor.getDate() - 1)
  }
  throw new Error('شروع ماه شمسی پیدا نشد.')
}

export function getJalaliCalendarMonth(referenceDate: Date): {
  title: string
  offset: number
  days: JalaliCalendarDay[]
} {
  const firstDay = getJalaliMonthStart(referenceDate)
  const firstParts = getJalaliParts(firstDay)
  const days: JalaliCalendarDay[] = []

  for (let offset = 0; offset < 32; offset += 1) {
    const date = new Date(firstDay)
    date.setDate(firstDay.getDate() + offset)
    const parts = getJalaliParts(date)
    if (parts.year !== firstParts.year || parts.month !== firstParts.month) break
    days.push({
      date,
      isoDate: toIsoDate(date),
      dayNumber: parts.day,
      label: persianDayFormatter.format(parts.day),
    })
  }

  return {
    title: jalaliMonthFormatter.format(firstDay),
    offset: (firstDay.getDay() + 1) % 7,
    days,
  }
}

export function getPersianWeekdayLabels(): string[] {
  // 6 January 2024 is a Saturday; Persian weeks start on Saturday.
  const saturday = new Date(2024, 0, 6, 12)
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(saturday)
    date.setDate(saturday.getDate() + index)
    return weekdayFormatter.format(date)
  })
}

export function shiftJalaliMonth(referenceDate: Date, amount: -1 | 1): Date {
  const month = getJalaliCalendarMonth(referenceDate)
  const boundary = amount < 0 ? month.days[0].date : month.days[month.days.length - 1].date
  const shifted = new Date(boundary)
  shifted.setDate(shifted.getDate() + (amount < 0 ? -1 : 1))
  return shifted
}

export function formatJalaliDate(value: string): string {
  if (!value) return ''
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(parseIsoDate(value))
}
