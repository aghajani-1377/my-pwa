import { useState, type FormEvent } from 'react'
import { ArrowDownLeft, ArrowUpLeft, X } from 'lucide-react'
import JalaliDatePicker from './JalaliDatePicker'
import { recordCashFlowTransaction } from '../services/assetStorage'
import type { CashFlowTransaction, CashFlowTransactionType } from '../types/cashFlow'
import { formatNumber } from '../utils/format'

interface CashFlowTransactionModalProps {
  initialType: CashFlowTransactionType
  onClose: () => void
  onSaved: (transaction: CashFlowTransaction) => void
}

const incomeCategories = ['حقوق و دستمزد', 'پاداش', 'درآمد کسب‌وکار', 'سود دریافتی', 'هدیه و کمک‌هزینه', 'فروش کالا یا خدمات', 'سایر درآمدها']
const expenseCategories = ['خوراک و رستوران', 'مسکن و اجاره', 'قبوض و خدمات', 'حمل‌ونقل', 'خرید روزمره', 'سلامت و درمان', 'آموزش', 'تفریح و سفر', 'اقساط و بدهی', 'سایر هزینه‌ها']

const normalizeDigits = (value: string) => value
  .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
  .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))

const parseAmount = (value: string) => Number(normalizeDigits(value).replace(/[٬,\s]/g, '').replace(/٫/g, '.')) || 0
const formatInputAmount = (value: number) => value > 0 ? new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }).format(Math.round(value)) : ''

function todayIsoDate() {
  const today = new Date()
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
}

export default function CashFlowTransactionModal({ initialType, onClose, onSaved }: CashFlowTransactionModalProps) {
  const [type, setType] = useState<CashFlowTransactionType>(initialType)
  const [category, setCategory] = useState((initialType === 'income' ? incomeCategories : expenseCategories)[0])
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayIsoDate)
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const categories = type === 'income' ? incomeCategories : expenseCategories
  const amountNumber = parseAmount(amount)

  const changeType = (nextType: CashFlowTransactionType) => {
    setType(nextType)
    setCategory((nextType === 'income' ? incomeCategories : expenseCategories)[0])
    setError('')
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (amountNumber <= 0) {
      setError('مبلغ را بیشتر از صفر وارد کن.')
      return
    }
    if (!date) {
      setError('تاریخ تراکنش را انتخاب کن.')
      return
    }

    setSaving(true)
    setError('')
    try {
      const saved = await recordCashFlowTransaction({
        type,
        category,
        amountToman: amountNumber,
        date,
        description,
      })
      onSaved(saved)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'ثبت تراکنش ناموفق بود. دوباره تلاش کن.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}>
      <section className="asset-modal panel cashflow-modal" role="dialog" aria-modal="true" aria-labelledby="cashflow-form-title">
        <div className="modal-heading">
          <h2 id="cashflow-form-title">ثبت {type === 'income' ? 'درآمد' : 'هزینه'} جدید</h2>
          <button className="modal-close" onClick={onClose} type="button" aria-label="بستن" disabled={saving}><X size={20} /></button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="cashflow-type-switch" role="group" aria-label="نوع تراکنش">
            <button type="button" className={type === 'income' ? 'is-active income' : 'income'} onClick={() => changeType('income')} aria-pressed={type === 'income'}>
              <ArrowDownLeft size={16} /> درآمد
            </button>
            <button type="button" className={type === 'expense' ? 'is-active expense' : 'expense'} onClick={() => changeType('expense')} aria-pressed={type === 'expense'}>
              <ArrowUpLeft size={16} /> هزینه
            </button>
          </div>

          <label className="form-field">
            <span>مبلغ (تومان)</span>
            <input
              autoFocus
              inputMode="numeric"
              value={amount}
              onChange={(event) => setAmount(formatInputAmount(parseAmount(event.target.value)))}
              placeholder="مثلاً ۱۵٬۰۰۰٬۰۰۰"
              aria-label="مبلغ به تومان"
            />
            {amountNumber > 0 && <small className="field-hint">{formatNumber(amountNumber)} تومان</small>}
          </label>

          <label className="form-field">
            <span>دسته‌بندی</span>
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              {categories.map((item) => <option value={item} key={item}>{item}</option>)}
            </select>
          </label>

          <div className="form-field">
            <span>تاریخ تراکنش</span>
            <JalaliDatePicker value={date} onChange={setDate} label="انتخاب تاریخ تراکنش" />
          </div>

          <label className="form-field">
            <span>توضیحات (اختیاری)</span>
            <input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="مثلاً حقوق آذرماه یا خرید هفتگی" maxLength={120} />
          </label>

          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="form-actions">
            <button className="secondary-button" onClick={onClose} type="button" disabled={saving}>انصراف</button>
            <button className={`primary-button cashflow-submit ${type}`} disabled={saving} type="submit">
              {saving ? 'در حال ذخیره…' : `ثبت ${type === 'income' ? 'درآمد' : 'هزینه'}`}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}
