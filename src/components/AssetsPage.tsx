import { useEffect, useMemo, useState } from 'react'
import { ArrowDownLeft, ArrowUpLeft, History, Pencil, Plus, Trash2, X } from 'lucide-react'
import { MARKET_ASSETS } from '../services/marketApi'
import { addAsset, deleteAsset, getAssetActivities, getAssets, getTransactions, recordTransaction, updateAsset } from '../services/assetStorage'
import type { UserAsset } from '../types/asset'
import type { AssetTransaction, TransactionType } from '../types/transaction'
import type { AssetActivity } from '../types/activity'
import type { AssetId, MarketRate } from '../types/market'
import { formatNumber } from '../utils/format'
import JalaliDatePicker from './JalaliDatePicker'
import type { AppSection } from './BottomNavigation'
import { calculatePortfolioPerformance, calculateAssetUnrealizedProfitLoss, formatSignedPercent, formatSignedToman, getAssetCostBasis, getAssetCurrentValue, getProfitLossTone } from '../utils/performance'

interface AssetsPageProps { rates: MarketRate[]; onNavigate: (section: AppSection) => void }
type Choice = { id: string; name: string; category: 'market' | 'cash' | 'stock' | 'other'; marketAssetId: AssetId | null; unit: string }
const choices: Choice[] = [
  ...MARKET_ASSETS.map((item) => ({ id: item.id, name: item.name, category: 'market' as const, marketAssetId: item.id, unit: item.id === 'usd' || item.id === 'eur' || item.id === 'usdt' ? 'واحد' : item.id === 'coin-emami' ? 'قطعه' : item.id === 'btc' ? 'واحد' : 'گرم' })),
  { id: 'cash', name: 'وجه نقد', category: 'cash', marketAssetId: null, unit: 'تومان' },
  { id: 'stock', name: 'سهام', category: 'stock', marketAssetId: null, unit: 'سهم' },
  { id: 'other', name: 'سایر دارایی‌ها', category: 'other', marketAssetId: null, unit: 'واحد' },
]
const normalizeDigits = (value: string) => value.replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))).replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
const parseAmount = (value: string) => Number(normalizeDigits(value).replace(/[٬,\s]/g, '').replace(/٫/g, '.')) || 0
const formatInputNumber = (value: number) => value > 0 ? new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 4 }).format(value) : ''
const formatPersianDate = (isoDate: string) => {
  if (!isoDate) return ''
  const date = new Date(`${isoDate}T12:00:00`)
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}
const localDateString = () => {
  const date = new Date()
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
const money = (value: number) => `${formatNumber(Math.round(value))} تومان`

export default function AssetsPage({ rates, onNavigate }: AssetsPageProps) {
  const [assets, setAssets] = useState<UserAsset[]>([])
  const [transactions, setTransactions] = useState<AssetTransaction[]>([])
  const [activities, setActivities] = useState<AssetActivity[]>([])
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [isTransactionFormOpen, setIsTransactionFormOpen] = useState(false)
  const [editingAsset, setEditingAsset] = useState<UserAsset | null>(null)
  const [choiceId, setChoiceId] = useState('gold-18k')
  const [amount, setAmount] = useState('')
  const [value, setValue] = useState('')
  const [purchaseDate, setPurchaseDate] = useState('')
  const [costBasis, setCostBasis] = useState('')
  const [costBasisEdited, setCostBasisEdited] = useState(false)
  const [valueEdited, setValueEdited] = useState(false)
  const [transactionType, setTransactionType] = useState<TransactionType>('buy')
  const [transactionAssetId, setTransactionAssetId] = useState('')
  const [transactionAmount, setTransactionAmount] = useState('')
  const [transactionUnitPrice, setTransactionUnitPrice] = useState('')
  const [transactionDate, setTransactionDate] = useState('')
  const [transactionNotes, setTransactionNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [savingTransaction, setSavingTransaction] = useState(false)
  const [error, setError] = useState('')

  const choice = choices.find((item) => item.id === choiceId) ?? choices[0]
  const rate = rates.find((item) => item.id === choice.marketAssetId)
  const amountNumber = parseAmount(amount)
  const valueNumber = parseAmount(value)
  const costBasisNumber = parseAmount(costBasis)
  const hasTomanMarketRate = rate?.displayUnit === 'تومان'
  const calculatedValue = rate && hasTomanMarketRate ? amountNumber * rate.price : valueNumber
  const performance = useMemo(() => calculatePortfolioPerformance(assets, transactions, rates), [assets, transactions, rates])
  const total = performance.currentValueToman
  const selectedTransactionAsset = assets.find((item) => item.id === transactionAssetId) ?? null
  const transactionAmountNumber = parseAmount(transactionAmount)
  const transactionUnitPriceNumber = selectedTransactionAsset?.category === 'cash' ? 1 : parseAmount(transactionUnitPrice)
  const transactionTotal = transactionAmountNumber * transactionUnitPriceNumber
  const selectedAssetRate = selectedTransactionAsset?.marketAssetId
    ? (() => { const selectedRate = rates.find((item) => item.id === selectedTransactionAsset.marketAssetId); return selectedRate?.displayUnit === 'تومان' ? selectedRate.price : null })()
    : null

  const loadAssets = async () => {
    try { setAssets(await getAssets()); setError('') }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'خواندن دارایی‌ها ناموفق بود.') }
  }
  const loadTransactionHistory = async () => {
    try { setTransactions(await getTransactions()) }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'خواندن سوابق معاملات ناموفق بود.') }
  }
  const loadActivityHistory = async () => {
    try { setActivities(await getAssetActivities()) }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'خواندن تاریخچه تغییرات ناموفق بود.') }
  }
  useEffect(() => { void loadAssets(); void loadTransactionHistory(); void loadActivityHistory() }, [])

  useEffect(() => {
    if (rate && hasTomanMarketRate && !valueEdited) setValue(formatInputNumber(Math.round(amountNumber * rate.price)))
  }, [amountNumber, rate, valueEdited])

  const resetForm = () => { setAmount(''); setValue(''); setPurchaseDate(''); setCostBasis(''); setCostBasisEdited(false); setValueEdited(false); setChoiceId('gold-18k'); setError('') }
  const openNewAssetForm = () => { setEditingAsset(null); resetForm(); setIsFormOpen(true) }
  const openEditAssetForm = (asset: UserAsset) => {
    setEditingAsset(asset)
    setChoiceId(asset.marketAssetId ?? asset.category)
    setAmount(formatInputNumber(asset.amount))
    setValue(formatInputNumber(asset.totalValueToman))
    setPurchaseDate(asset.purchaseDate ?? '')
    setCostBasis(formatInputNumber(asset.costBasisToman ?? asset.totalValueToman))
    setCostBasisEdited(false)
    setValueEdited(true)
    setError('')
    setIsFormOpen(true)
  }
  const closeAssetForm = () => { setIsFormOpen(false); setEditingAsset(null); resetForm() }
  const handleChoiceChange = (nextId: string) => {
    setChoiceId(nextId); setAmount(''); setValue(''); setCostBasis(''); setCostBasisEdited(false); setValueEdited(false)
  }
  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const finalAmount = choice.category === 'cash' ? valueNumber : amountNumber
    const finalValue = choice.category === 'market' && rate && hasTomanMarketRate && !valueEdited ? amountNumber * rate.price : valueNumber
    if (choice.category === 'market' && !hasTomanMarketRate && !valueEdited) { setError('نرخ تومانی این دارایی دریافت نشده است. لطفاً ارزش تومانی را دستی وارد کن یا بعداً دوباره تلاش کن.'); return }
    if (finalAmount <= 0 || finalValue <= 0) { setError('مقدار و ارزش دارایی باید بیشتر از صفر باشد.'); return }
    setSaving(true); setError('')
    try {
      const hasCustomCostBasis = choice.category !== 'cash' && costBasisNumber > 0
      const assetData = { marketAssetId: choice.marketAssetId, category: choice.category, name: choice.name, amount: finalAmount, unit: choice.unit, totalValueToman: finalValue, costBasisToman: hasCustomCostBasis ? costBasisNumber : finalValue, costBasisEstimated: choice.category === 'cash' ? false : hasCustomCostBasis ? (editingAsset && !costBasisEdited ? (editingAsset.costBasisEstimated ?? false) : false) : true, purchaseDate: purchaseDate || null }
      if (editingAsset) await updateAsset(editingAsset.id, assetData)
      else await addAsset(assetData)
      await Promise.all([loadAssets(), loadActivityHistory()]); closeAssetForm()
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'ذخیره دارایی ناموفق بود.') }
    finally { setSaving(false) }
  }

  const handleDelete = async (id: string) => {
    try { await deleteAsset(id); await Promise.all([loadAssets(), loadActivityHistory()]) }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'حذف دارایی ناموفق بود.') }
  }

  const getInitialTransactionPrice = (asset: UserAsset) => {
    if (asset.category === 'cash') return 1
    if (asset.marketAssetId) {
      const marketRate = rates.find((item) => item.id === asset.marketAssetId)
      if (marketRate?.displayUnit === 'تومان' && marketRate.price > 0) return marketRate.price
    }
    return asset.amount > 0 ? asset.totalValueToman / asset.amount : 0
  }

  const openTransactionForm = () => {
    if (assets.length === 0) {
      setError('برای ثبت معامله، ابتدا یک دارایی اضافه کن.')
      return
    }
    const initialAsset = assets[0]
    setTransactionType('buy')
    setTransactionAssetId(initialAsset.id)
    setTransactionAmount('')
    setTransactionUnitPrice(formatInputNumber(getInitialTransactionPrice(initialAsset)))
    setTransactionDate(localDateString())
    setTransactionNotes('')
    setError('')
    setIsTransactionFormOpen(true)
  }

  void openTransactionForm // retained internally; no transaction entry point is shown in this MVP.

  const handleTransactionAssetChange = (assetId: string) => {
    const nextAsset = assets.find((item) => item.id === assetId)
    setTransactionAssetId(assetId)
    setTransactionAmount('')
    setTransactionUnitPrice(nextAsset ? formatInputNumber(getInitialTransactionPrice(nextAsset)) : '')
  }

  const closeTransactionForm = () => {
    setIsTransactionFormOpen(false)
    setTransactionAmount('')
    setTransactionUnitPrice('')
    setTransactionNotes('')
    setError('')
  }

  const handleTransactionSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedTransactionAsset) { setError('دارایی موردنظر را انتخاب کن.'); return }
    if (transactionAmountNumber <= 0) { setError('مقدار معامله باید بیشتر از صفر باشد.'); return }
    if (transactionUnitPriceNumber <= 0 || transactionTotal <= 0) { setError('قیمت هر واحد باید بیشتر از صفر باشد.'); return }
    if (transactionType === 'sell' && transactionAmountNumber > selectedTransactionAsset.amount + 1e-8) {
      setError(`موجودی کافی نیست. حداکثر مقدار قابل فروش ${formatNumber(selectedTransactionAsset.amount)} ${selectedTransactionAsset.unit} است.`)
      return
    }
    if (!transactionDate) { setError('تاریخ معامله را وارد کن.'); return }

    setSavingTransaction(true)
    setError('')
    try {
      await recordTransaction({
        assetId: selectedTransactionAsset.id,
        assetName: selectedTransactionAsset.name,
        type: transactionType,
        amount: transactionAmountNumber,
        unit: selectedTransactionAsset.unit,
        unitPriceToman: transactionUnitPriceNumber,
        totalValueToman: transactionTotal,
        transactionDate,
        notes: transactionNotes.trim(),
      }, selectedAssetRate)
      await Promise.all([loadAssets(), loadTransactionHistory()])
      closeTransactionForm()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'ثبت معامله ناموفق بود.')
    } finally {
      setSavingTransaction(false)
    }
  }

  return (
    <main className="assets-page">
      <section className="assets-summary panel">
        <div className="assets-summary-main">
          <span className="card-kicker">مجموع ارزش دارایی‌های شما</span>
          <strong>{money(total)}</strong>
          <span className="total-note">ارزش روز دارایی‌های ثبت‌شده</span>
        </div>
      </section>

      <div className="assets-heading">
        <div><h1>دارایی‌های من</h1><p>دارایی‌هایت را ثبت و مدیریت کن.</p></div>
        <div className="assets-heading-actions">
          <button className="primary-button" onClick={openNewAssetForm} type="button"><Plus size={16} /> افزودن دارایی</button>
        </div>
      </div>

      {error && !isFormOpen && !isTransactionFormOpen && <p className="inline-alert" role="alert">{error}</p>}
      {assets.length === 0 ? (
        <section className="assets-empty panel"><span className="empty-asset-icon"><Plus size={23} /></span><strong>هنوز دارایی‌ای ثبت نکرده‌ای</strong><p>اولین دارایی‌ات را اضافه کن تا ارزش سبدت محاسبه شود.</p><button className="secondary-button" onClick={openNewAssetForm} type="button">افزودن اولین دارایی</button></section>
      ) : (
        <section className="asset-list">{assets.map((asset) => {
          const currentValue = getAssetCurrentValue(asset, rates)
          const costBasis = getAssetCostBasis(asset)
          const unrealized = calculateAssetUnrealizedProfitLoss(asset, rates)
          const returnPercent = costBasis > 0 ? (unrealized / costBasis) * 100 : 0
          return <article className="user-asset-card panel" key={asset.id}>
            <div className="user-asset-top">
              <div className="asset-card-info">
                <strong>{asset.name}</strong>
                <small>{formatNumber(asset.amount)} {asset.unit}</small>
                {asset.purchaseDate && <small className="purchase-date">تاریخ خرید: {formatPersianDate(asset.purchaseDate)}</small>}
              </div>
              <div className="asset-card-actions">
                <button className="edit-asset" onClick={() => openEditAssetForm(asset)} type="button" aria-label={`ویرایش ${asset.name}`}><Pencil size={16} /></button>
                <button className="delete-asset" onClick={() => void handleDelete(asset.id)} type="button" aria-label={`حذف ${asset.name}`}><Trash2 size={16} /></button>
              </div>
            </div>
            <strong className="user-asset-value">{money(currentValue)}</strong>
            <div className="asset-card-performance">
              <span>بهای تمام‌شده: {money(costBasis)}</span>
              <strong className={getProfitLossTone(unrealized)}>سود/زیان: {formatSignedToman(unrealized)} ({formatSignedPercent(returnPercent)})</strong>
            </div>
          </article>
        })}</section>
      )}

      <section className="asset-activity-history panel">
        <div className="history-heading">
          <div className="history-title"><History size={17} /><div><strong>تاریخچه تغییرات دارایی</strong><small>{formatNumber(activities.length)} تغییر ثبت‌شده</small></div></div>
          <button className="text-action" onClick={() => onNavigate('asset-history')} type="button">مشاهده تاریخچه</button>
        </div>
      </section>

      {isFormOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeAssetForm() }}><section className="asset-modal panel" role="dialog" aria-modal="true" aria-labelledby="asset-form-title"><div className="modal-heading"><h2 id="asset-form-title">{editingAsset ? 'ویرایش دارایی' : 'افزودن دارایی'}</h2><button className="modal-close" onClick={closeAssetForm} type="button" aria-label="بستن"><X size={20} /></button></div><form onSubmit={handleSave}><label className="form-field"><span>نوع دارایی</span><select value={choiceId} onChange={(event) => handleChoiceChange(event.target.value)}>{choices.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
        {choice.category === 'cash' ? <label className="form-field"><span>مبلغ (تومان)</span><input inputMode="numeric" value={value} onChange={(event) => setValue(formatInputNumber(parseAmount(event.target.value)))} placeholder="مثلاً ۵۰٬۰۰۰٬۰۰۰" /></label> : <><label className="form-field"><span>مقدار ({choice.unit})</span><input inputMode="decimal" value={amount} onChange={(event) => { const nextAmount = event.target.value; setAmount(nextAmount); setValueEdited(false); if (rate) setValue(formatInputNumber(Math.round(parseAmount(nextAmount) * rate.price))) }} placeholder="مقدار دارایی را وارد کن" /></label><label className="form-field"><span>ارزش کل (تومان)</span><input inputMode="numeric" value={value} onChange={(event) => { const nextValue = formatInputNumber(parseAmount(event.target.value)); setValue(nextValue); setValueEdited(true); if (rate && parseAmount(nextValue) > 0) setAmount(formatInputNumber(parseAmount(nextValue) / rate.price)) }} placeholder="ارزش تومانی دارایی" />{rate && <small className="field-hint">نرخ فعلی هر {choice.unit}: {money(rate.price)}</small>}</label></>}
        {choice.category !== 'cash' && <label className="form-field"><span>{editingAsset ? 'بهای تمام‌شده باقی‌مانده' : 'بهای تمام‌شده اولیه'} (تومان)</span><input inputMode="numeric" value={costBasis} onChange={(event) => { setCostBasis(formatInputNumber(parseAmount(event.target.value))); setCostBasisEdited(true) }} placeholder="مجموع مبلغ پرداخت‌شده برای تهیه دارایی" /><small className="field-hint">اگر قیمت خرید واقعی را نمی‌دانی، خالی بگذار تا ارزش ثبت‌شده به‌عنوان مبنای تخمینی استفاده شود.</small></label>}
        <label className="form-field"><span>تاریخ خرید (اختیاری)</span><JalaliDatePicker value={purchaseDate} onChange={setPurchaseDate} label="انتخاب تاریخ خرید" /></label>
        {choice.category === 'market' && rate && hasTomanMarketRate && amountNumber > 0 && !valueEdited && <div className="calculation-preview"><span>ارزش محاسبه‌شده</span><strong>{money(calculatedValue)}</strong></div>}
        {error && isFormOpen && <p className="form-error" role="alert">{error}</p>}<div className="form-actions"><button className="secondary-button" onClick={closeAssetForm} type="button">انصراف</button><button className="primary-button" disabled={saving} type="submit">{saving ? 'در حال ذخیره…' : editingAsset ? 'ذخیره تغییرات' : 'ذخیره دارایی'}</button></div></form></section></div>}

      {isTransactionFormOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeTransactionForm() }}><section className="asset-modal panel" role="dialog" aria-modal="true" aria-labelledby="transaction-form-title"><div className="modal-heading"><h2 id="transaction-form-title">ثبت معامله جدید</h2><button className="modal-close" onClick={closeTransactionForm} type="button" aria-label="بستن"><X size={20} /></button></div>
        <form onSubmit={handleTransactionSave}>
          <div className="transaction-type-switch" role="group" aria-label="نوع معامله"><button type="button" className={transactionType === 'buy' ? 'is-active buy' : ''} onClick={() => setTransactionType('buy')}><ArrowDownLeft size={16} /> خرید</button><button type="button" className={transactionType === 'sell' ? 'is-active sell' : ''} onClick={() => setTransactionType('sell')}><ArrowUpLeft size={16} /> فروش</button></div>
          <p className="transaction-form-hint">با ثبت معامله، موجودی بلافاصله به‌روزرسانی می‌شود. ارزش دارایی‌های بازارمحور با نرخ فعلی و ارزش سایر دارایی‌ها بر اساس مبلغ خرید و مقدار فروش محاسبه می‌شود.</p>
          <label className="form-field"><span>دارایی</span><select value={transactionAssetId} onChange={(event) => handleTransactionAssetChange(event.target.value)}>{assets.map((asset) => <option value={asset.id} key={asset.id}>{asset.name}</option>)}</select></label>
          {selectedTransactionAsset && <div className="available-amount">موجودی فعلی: <strong>{formatNumber(selectedTransactionAsset.amount)} {selectedTransactionAsset.unit}</strong></div>}
          <label className="form-field"><span>{selectedTransactionAsset?.category === 'cash' ? 'مبلغ معامله (تومان)' : `مقدار معامله (${selectedTransactionAsset?.unit ?? 'واحد'})`}</span><input inputMode="decimal" value={transactionAmount} onChange={(event) => setTransactionAmount(formatInputNumber(parseAmount(event.target.value)))} placeholder="مقدار را وارد کن" /></label>
          {selectedTransactionAsset?.category !== 'cash' && <label className="form-field"><span>قیمت هر واحد (تومان)</span><input inputMode="numeric" value={transactionUnitPrice} onChange={(event) => setTransactionUnitPrice(formatInputNumber(parseAmount(event.target.value)))} placeholder="قیمت هر واحد" />{selectedAssetRate && <small className="field-hint">نرخ فعلی بازار: {money(selectedAssetRate)}</small>}</label>}
          {transactionAmountNumber > 0 && transactionTotal > 0 && <div className="calculation-preview"><span>مبلغ کل معامله</span><strong>{money(transactionTotal)}</strong></div>}
          <label className="form-field"><span>تاریخ معامله</span><div className="date-input-wrap"><input className={`date-input ${transactionDate ? 'has-value' : 'is-empty'}`} type="date" lang="fa-IR" value={transactionDate} onChange={(event) => setTransactionDate(event.target.value)} onClick={(event) => { try { event.currentTarget.showPicker() } catch { /* مرورگرهای بدون showPicker از رفتار پیش‌فرض استفاده می‌کنند. */ } }} aria-label="انتخاب تاریخ معامله" />{!transactionDate && <span className="date-placeholder" aria-hidden="true">تاریخ را وارد کنید</span>}</div>{transactionDate && <small className="field-hint">{formatPersianDate(transactionDate)}</small>}</label>
          <label className="form-field"><span>یادداشت (اختیاری)</span><textarea rows={2} value={transactionNotes} onChange={(event) => setTransactionNotes(event.target.value)} placeholder="توضیح کوتاه درباره معامله" /></label>
          {error && isTransactionFormOpen && <p className="form-error" role="alert">{error}</p>}
          <div className="form-actions"><button className="secondary-button" onClick={closeTransactionForm} type="button">انصراف</button><button className="primary-button" disabled={savingTransaction} type="submit">{savingTransaction ? 'در حال ثبت…' : 'ثبت معامله'}</button></div>
        </form>
      </section></div>}
    </main>
  )
}
