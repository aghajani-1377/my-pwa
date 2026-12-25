import { useEffect, useState } from 'react'
import { ArrowDownLeft, ArrowUpLeft, History } from 'lucide-react'
import { getAssetActivities, getTransactions } from '../services/assetStorage'
import type { AssetActivity } from '../types/activity'
import type { AssetTransaction } from '../types/transaction'
import { formatNumber, formatToman } from '../utils/format'
import { formatJalaliDate } from '../utils/jalaliCalendar'

function HistoryPageHeader({ title, description, countLabel }: { title: string; description: string; countLabel: string }) {
  return (
    <div className="history-page-heading">
      <div className="history-page-title-icon"><History size={19} /></div>
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <span className="history-page-count">{countLabel}</span>
    </div>
  )
}

export function TransactionHistoryPage() {
  const [transactions, setTransactions] = useState<AssetTransaction[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let mounted = true
    void getTransactions()
      .then((items) => { if (mounted) setTransactions(items) })
      .catch((caught: unknown) => { if (mounted) setError(caught instanceof Error ? caught.message : 'خواندن سوابق معاملات ناموفق بود.') })
      .finally(() => { if (mounted) setLoading(false) })
    return () => { mounted = false }
  }, [])

  return (
    <main className="history-page">
      <section className="history-page-card panel">
        <HistoryPageHeader title="سوابق معاملات" description="تمام خریدها و فروش‌های ثبت‌شده برای دارایی‌ها" countLabel={`${formatNumber(transactions.length)} معامله`} />
        {loading ? <p className="history-page-message">در حال دریافت سوابق معاملات…</p> : error ? <p className="history-page-message history-page-error" role="alert">{error}</p> : transactions.length === 0 ? (
          <div className="history-page-empty"><ReceiptEmptyIcon /><strong>هنوز معامله‌ای ثبت نشده است</strong><p>بعد از ثبت اولین خرید یا فروش، سوابق آن در این صفحه نمایش داده می‌شود.</p></div>
        ) : (
          <div className="transaction-list history-page-list">
            {transactions.map((transaction) => (
              <article className="transaction-row" key={transaction.id}>
                <span className={`transaction-type-icon ${transaction.type}`} aria-hidden="true">{transaction.type === 'buy' ? <ArrowDownLeft size={17} /> : <ArrowUpLeft size={17} />}</span>
                <div className="transaction-details">
                  <strong>{transaction.type === 'buy' ? 'خرید' : 'فروش'} {transaction.assetName}</strong>
                  <small>{formatNumber(transaction.amount)} {transaction.unit} · هر واحد {formatToman(transaction.unitPriceToman)}</small>
                  <small>{formatJalaliDate(transaction.transactionDate)} · موجودی پس از معامله: {formatNumber(transaction.amountAfter)} {transaction.unit}</small>
                  <small>ارزش دارایی پس از معامله: {formatToman(transaction.totalValueAfterToman)}</small>
                  {transaction.type === 'sell' && typeof transaction.realizedProfitLossToman === 'number' && <small className={`transaction-realized ${transaction.realizedProfitLossToman >= 0 ? 'positive' : 'negative'}`}>سود/زیان تحقق‌یافته: {transaction.realizedProfitLossToman > 0 ? '+' : transaction.realizedProfitLossToman < 0 ? '−' : ''}{formatToman(Math.abs(transaction.realizedProfitLossToman))}</small>}
                  {transaction.notes && <small className="transaction-note">{transaction.notes}</small>}
                </div>
                <strong className="transaction-total">{formatToman(transaction.totalValueToman)}</strong>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}

export function AssetActivityHistoryPage() {
  const [activities, setActivities] = useState<AssetActivity[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let mounted = true
    void getAssetActivities()
      .then((items) => { if (mounted) setActivities(items) })
      .catch((caught: unknown) => { if (mounted) setError(caught instanceof Error ? caught.message : 'خواندن تاریخچه دارایی‌ها ناموفق بود.') })
      .finally(() => { if (mounted) setLoading(false) })
    return () => { mounted = false }
  }, [])

  return (
    <main className="history-page">
      <section className="history-page-card panel">
        <HistoryPageHeader title="تاریخچه دارایی‌ها" description="رویدادهای ایجاد، ویرایش و حذف دارایی‌ها" countLabel={`${formatNumber(activities.length)} تغییر`} />
        {loading ? <p className="history-page-message">در حال دریافت تاریخچه دارایی‌ها…</p> : error ? <p className="history-page-message history-page-error" role="alert">{error}</p> : activities.length === 0 ? (
          <div className="history-page-empty"><History size={25} /><strong>هنوز تغییری ثبت نشده است</strong><p>تغییرات بعدی دارایی‌ها در این صفحه نمایش داده می‌شوند.</p></div>
        ) : (
          <div className="transaction-list history-page-list">
            {activities.map((activity) => {
              const snapshot = activity.type === 'deleted' ? activity.before : activity.after
              const actionLabel = activity.type === 'created' ? 'دارایی اضافه شد' : activity.type === 'updated' ? 'اطلاعات دارایی ویرایش شد' : 'دارایی حذف شد'
              return (
                <article className="activity-row" key={activity.id}>
                  <span className={`activity-type-icon ${activity.type}`} aria-hidden="true"><History size={15} /></span>
                  <div className="transaction-details">
                    <strong>{actionLabel}: {activity.assetName}</strong>
                    {activity.changedFields.length > 0 && <small>فیلدهای تغییرکرده: {activity.changedFields.join('، ')}</small>}
                    {snapshot && <small>{formatNumber(snapshot.amount)} {snapshot.unit} · {formatToman(snapshot.totalValueToman)}</small>}
                    {activity.type === 'updated' && activity.before && activity.after && <>
                      {activity.before.name !== activity.after.name && <small>نام: {activity.before.name} ← {activity.after.name}</small>}
                      {activity.before.amount !== activity.after.amount && <small>مقدار: {formatNumber(activity.before.amount)} ← {formatNumber(activity.after.amount)} {activity.after.unit}</small>}
                      {activity.before.totalValueToman !== activity.after.totalValueToman && <small>ارزش: {formatToman(activity.before.totalValueToman)} ← {formatToman(activity.after.totalValueToman)}</small>}
                      {typeof activity.before.costBasisToman === 'number' && typeof activity.after.costBasisToman === 'number' && activity.before.costBasisToman !== activity.after.costBasisToman && <small>بهای تمام‌شده: {formatToman(activity.before.costBasisToman)} ← {formatToman(activity.after.costBasisToman)}</small>}
                      {activity.before.purchaseDate !== activity.after.purchaseDate && <small>تاریخ خرید: {activity.before.purchaseDate ? formatJalaliDate(activity.before.purchaseDate) : 'ثبت نشده'} ← {activity.after.purchaseDate ? formatJalaliDate(activity.after.purchaseDate) : 'ثبت نشده'}</small>}
                    </>}
                    <small>{formatJalaliDate(activity.createdAt.slice(0, 10))}</small>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>
    </main>
  )
}

function ReceiptEmptyIcon() {
  return <span className="history-empty-icon"><History size={25} /></span>
}
