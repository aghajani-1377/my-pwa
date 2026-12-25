const persianNumber = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 })
const persianDateTime = new Intl.DateTimeFormat('fa-IR', {
  calendar: 'persian',
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Tehran',
})

export function formatNumber(value: number, maximumFractionDigits = 2): string {
  return new Intl.NumberFormat('fa-IR', { maximumFractionDigits }).format(value)
}

export function formatToman(value: number): string {
  return `${persianNumber.format(value)} تومان`
}

export function formatDateTime(value: string | Date | null): string {
  if (!value) return 'زمان نامشخص'
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return 'زمان نامشخص'
  return persianDateTime.format(date)
}

export function formatRelativeChange(value: number | null): string {
  if (value === null) return '—'
  return `${formatNumber(Math.abs(value))}٪`
}
