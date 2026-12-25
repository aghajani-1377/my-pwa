import { useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import {
  formatJalaliDate,
  getJalaliCalendarMonth,
  getPersianWeekdayLabels,
  parseIsoDate,
  shiftJalaliMonth,
  toIsoDate,
} from '../utils/jalaliCalendar'

interface JalaliDatePickerProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  label?: string
  maxDate?: string
}

const weekdayLabels = getPersianWeekdayLabels()

export default function JalaliDatePicker({ value, onChange, placeholder = 'تاریخ را وارد کنید', label = 'انتخاب تاریخ', maxDate }: JalaliDatePickerProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [visibleMonth, setVisibleMonth] = useState<Date>(() => value ? parseIsoDate(value) : new Date())
  const month = getJalaliCalendarMonth(visibleMonth)
  const selectedIsoDate = value

  const openCalendar = () => {
    if (!isOpen) setVisibleMonth(value ? parseIsoDate(value) : new Date())
    setIsOpen((current) => !current)
  }

  const selectDate = (isoDate: string) => {
    onChange(isoDate)
    setIsOpen(false)
  }

  const goToToday = () => {
    const today = new Date()
    onChange(toIsoDate(today))
    setVisibleMonth(today)
    setIsOpen(false)
  }

  return (
    <div className="jalali-date-picker" dir="rtl">
      <button
        className={`jalali-date-trigger ${value ? 'has-value' : 'is-empty'}`}
        type="button"
        onClick={openCalendar}
        aria-label={label}
        aria-expanded={isOpen}
      >
        <span className="jalali-date-trigger-text">{value ? formatJalaliDate(value) : placeholder}</span>
        <CalendarDays size={17} aria-hidden="true" />
      </button>

      {isOpen && (
        <div className="jalali-calendar" role="dialog" aria-label="تقویم شمسی">
          <div className="jalali-calendar-header">
            <button type="button" className="jalali-calendar-nav" onClick={() => setVisibleMonth((current) => shiftJalaliMonth(current, 1))} aria-label="ماه بعد">
              <ChevronRight size={17} />
            </button>
            <strong>{month.title}</strong>
            <button type="button" className="jalali-calendar-nav" onClick={() => setVisibleMonth((current) => shiftJalaliMonth(current, -1))} aria-label="ماه قبل">
              <ChevronLeft size={17} />
            </button>
          </div>
          <div className="jalali-calendar-grid" role="grid">
            {weekdayLabels.map((weekday, index) => <span className="jalali-weekday" key={`${weekday}-${index}`}>{weekday}</span>)}
            {Array.from({ length: month.offset }, (_, index) => <span className="jalali-calendar-blank" key={`blank-${index}`} aria-hidden="true" />)}
            {month.days.map((day) => (
              <button
                className={`jalali-calendar-day ${day.isoDate === selectedIsoDate ? 'is-selected' : ''} ${day.isoDate === toIsoDate(new Date()) ? 'is-today' : ''} ${maxDate && day.isoDate > maxDate ? 'is-disabled' : ''}`}
                type="button"
                disabled={Boolean(maxDate && day.isoDate > maxDate)}
                key={day.isoDate}
                onClick={() => selectDate(day.isoDate)}
                aria-label={`${day.label} ${month.title}`}
                aria-pressed={day.isoDate === selectedIsoDate}
              >
                {day.label}
              </button>
            ))}
          </div>
          <div className="jalali-calendar-footer">
            <button type="button" className="text-action" onClick={goToToday}>امروز</button>
            <button type="button" className="text-action" onClick={() => setIsOpen(false)}>بستن</button>
          </div>
        </div>
      )}
    </div>
  )
}
