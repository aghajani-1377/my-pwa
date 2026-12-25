import { useMemo } from 'react'
import { ArrowDownRight, ArrowUpRight, CircleAlert, History, RefreshCw, TrendingUp } from 'lucide-react'
import type { UserAsset } from '../types/asset'
import type { AssetTransaction } from '../types/transaction'
import type { HistoricalRateSeries, MarketRate } from '../types/market'
import { buildHistoricalPurchaseComparisons, type HistoricalAlternativeResult, type HistoricalPurchaseInsight } from '../utils/historicalComparison'
import { formatNumber, formatToman } from '../utils/format'
import { formatJalaliDate } from '../utils/jalaliCalendar'
import { formatSignedToman, getProfitLossTone } from '../utils/performance'

interface HistoricalComparisonPageProps {
  assets: UserAsset[]
  transactions: AssetTransaction[]
  rates: MarketRate[]
  historical: HistoricalRateSeries
  loading: boolean
  error: string | null
  onRefresh: () => void
}

function formatQuantity(value: number, unit: string, assetId: HistoricalAlternativeResult['id']): string {
  const maximumFractionDigits = assetId === 'btc' ? 8 : ['usd', 'eur', 'usdt'].includes(assetId) ? 3 : 4
  return `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits }).format(value)} ${unit}`
}

function getDifferenceMessage(alternative: HistoricalAlternativeResult, actualProfitToman: number): string {
  const difference = alternative.differenceFromActualToman
  if (Math.abs(difference) < 1) return 'نتیجه تقریباً با خرید واقعی برابر می‌شد.'
  const amount = formatToman(Math.abs(difference))
  if (difference > 0 && actualProfitToman < 0 && alternative.profitToman < 0) {
    return `زیانت ${amount} کمتر می‌شد.`
  }
  if (difference > 0 && actualProfitToman >= 0 && alternative.profitToman > 0) {
    return `سودت ${amount} بیشتر می‌شد.`
  }
  if (difference > 0 && actualProfitToman < 0 && alternative.profitToman >= 0) {
    return `به‌جای زیان، سود می‌کردی؛ نتیجه ${amount} تومان بهتر می‌شد.`
  }
  if (difference > 0) return `نتیجه‌ات ${amount} بهتر می‌شد.`
  if (actualProfitToman > 0 && alternative.profitToman >= 0) return `سودت ${amount} کمتر می‌شد.`
  if (actualProfitToman < 0 && alternative.profitToman < actualProfitToman) return `زیانت ${amount} بیشتر می‌شد.`
  return `نتیجه‌ات ${amount} ضعیف‌تر می‌شد.`
}

function AlternativeRow({ item, actualProfitToman, isBest }: {
  item: HistoricalAlternativeResult
  actualProfitToman: number
  isBest: boolean
}) {
  const differenceIsPositive = item.differenceFromActualToman > 0
  const Icon = differenceIsPositive ? ArrowUpRight : ArrowDownRight
  return (
    <div className={`historical-alternative-row ${isBest ? 'is-best' : ''}`}>
      <div className="historical-alternative-main">
        <strong>{item.name}</strong>
        <span>مقدار فرضی: {formatQuantity(item.quantity, item.unitLabel, item.id)} · نرخ {formatJalaliDate(item.historicalDate)}</span>
        {item.historicalPriceEstimated && <em>برآورد بر پایه انس جهانی نقره</em>}
      </div>
      <div className="historical-alternative-values">
        <strong className={getProfitLossTone(item.profitToman)}>{formatSignedToman(item.profitToman)}</strong>
        <span className={getProfitLossTone(item.differenceFromActualToman)}>
          <Icon size={13} /> {getDifferenceMessage(item, actualProfitToman)}
        </span>
      </div>
      {isBest && <span className="historical-best-label">بهترین جایگزین</span>}
    </div>
  )
}

function PurchaseInsightCard({ item }: { item: HistoricalPurchaseInsight }) {
  const bestAlternative = item.alternatives[0]
  const actualProfitTone = getProfitLossTone(item.actualProfitToman)
  return (
    <article className="historical-purchase-card panel">
      <header className="historical-purchase-heading">
        <div>
          <span className="card-kicker">{item.purchaseSource === 'opening-position' ? 'دارایی ثبت‌شده از' : 'خرید ثبت‌شده در'} {formatJalaliDate(item.transactionDate)}</span>
          <h2>{item.assetName}</h2>
          <p>{formatQuantity(item.transactionAmount, item.transactionUnit, item.assetId)} · {item.isEstimatedPurchase ? 'بهای اولیه تخمینی' : 'مبلغ پرداخت‌شده'} {formatToman(item.investedToman)}</p>
        </div>
        <span className="historical-purchase-icon"><History size={19} /></span>
      </header>

      <section className="historical-actual-result">
        <div className="historical-actual-value">
          <span>ارزش امروز همین خرید</span>
          <strong>{formatToman(item.actualCurrentValueToman)}</strong>
        </div>
        <div className="historical-actual-profit">
          <span>سود / زیان تا امروز</span>
          <strong className={actualProfitTone}>{formatSignedToman(item.actualProfitToman)}</strong>
        </div>
      </section>

      {bestAlternative ? (
        <section className="historical-counterfactual">
          <div className="historical-counterfactual-heading">
            <span><TrendingUp size={15} /> اگر همان روز به‌جای {item.assetName}، این دارایی را می‌خریدی:</span>
            <strong>{bestAlternative.name}</strong>
          </div>
          <div className="historical-counterfactual-result">
            <div><span>سود / زیان فرضی</span><strong className={getProfitLossTone(bestAlternative.profitToman)}>{formatSignedToman(bestAlternative.profitToman)}</strong></div>
            <div><span>ارزش امروز سرمایه</span><strong>{formatToman(bestAlternative.currentValueToman)}</strong></div>
          </div>
          <p className={getProfitLossTone(bestAlternative.differenceFromActualToman)}>
            {getDifferenceMessage(bestAlternative, item.actualProfitToman)}
          </p>
        </section>
      ) : (
        <div className="historical-no-alternative">
          <CircleAlert size={16} />
          <span>برای تاریخ این خرید، داده کافی از دارایی‌های جایگزین در دسترس نیست.</span>
        </div>
      )}

      {item.alternatives.length > 0 && (
        <section className="historical-alternatives">
          <div className="historical-alternatives-title">
            <strong>اگر دارایی دیگری می‌خریدی</strong>
            <span>{formatNumber(item.alternatives.length)} دارایی قابل مقایسه</span>
          </div>
          {item.alternatives.map((alternative, index) => (
            <AlternativeRow
              key={alternative.id}
              item={alternative}
              actualProfitToman={item.actualProfitToman}
              isBest={index === 0}
            />
          ))}
          {item.omittedAlternativeCount > 0 && (
            <p className="historical-omitted-note">{formatNumber(item.omittedAlternativeCount)} دارایی به دلیل نبود نرخ معتبر یا تاریخچه کافی در این مقایسه نمایش داده نشده‌اند.</p>
          )}
        </section>
      )}

      <p className="historical-purchase-footnote">
        {item.hasSubsequentSale && 'برای این دارایی فروش بعدی ثبت شده است؛ این محاسبه با فرض نگه‌داری کامل مقدار خرید تا امروز انجام شده و سود فروش‌ها را به این خرید نسبت نمی‌دهد. '}
        نرخ امروز بر اساس آخرین داده بازار است. قیمت جایگزین تاریخی از {bestAlternative ? formatJalaliDate(bestAlternative.historicalDate) : formatJalaliDate(item.transactionDate)} استفاده می‌کند.
        {bestAlternative?.dateGapDays ? ` این داده ${formatNumber(bestAlternative.dateGapDays)} روز پیش از تاریخ خرید ثبت شده است.` : ''}
      </p>
    </article>
  )
}

export default function HistoricalComparisonPage({ assets, transactions, rates, historical, loading, error, onRefresh }: HistoricalComparisonPageProps) {
  const summary = useMemo(
    () => buildHistoricalPurchaseComparisons(transactions, assets, rates, historical),
    [assets, historical, rates, transactions],
  )

  const hasAnyBuy = transactions.some((transaction) => transaction.type === 'buy')
    || assets.some((asset) => asset.category === 'market' && Boolean(asset.marketAssetId)
      && Boolean(asset.openingPurchaseDate ?? asset.purchaseDate) && (asset.openingAmount ?? 0) > 0)
  const hasCurrentRates = rates.some((rate) => !rate.stale)

  return (
    <main className="historical-comparison-page">
      <header className="page-section-heading"><h1>مقایسه تاریخی</h1></header>

      {loading && <div className="market-state"><span className="loader-dot" /> در حال دریافت تاریخچه قیمت بازار برای بررسی خریدها…</div>}
      {error && <div className="inline-alert" role="alert"><CircleAlert size={17} /><span>{error}</span></div>}

      {!loading && summary.insights.length > 0 && (
        <section className="historical-purchase-list">
          <div className="historical-purchase-list-heading">
            <div><span className="card-kicker">بر اساس معاملات واقعی تو</span><h2>{formatNumber(summary.insights.length)} خرید قابل بررسی</h2></div>
            <button className="secondary-button historical-refresh-button" type="button" onClick={onRefresh}><RefreshCw size={14} /> به‌روزرسانی</button>
          </div>
          {summary.insights.map((item) => <PurchaseInsightCard key={item.transactionId} item={item} />)}
        </section>
      )}

      {!loading && summary.insights.length === 0 && (
        <section className="comparison-empty panel">
          <CircleAlert size={23} />
          {!hasAnyBuy ? (
            <>
              <strong>هنوز خریدی برای مقایسه ثبت نکرده‌ای</strong>
              <p>بعد از ثبت خرید یک دارایی بازارمحور در بخش «دارایی‌ها»، نتیجه واقعی خریدت با گزینه‌های جایگزین مقایسه می‌شود.</p>
            </>
          ) : summary.marketPurchaseCount === 0 ? (
            <>
              <strong>خرید بازارمحوری پیدا نشد</strong>
              <p>این تحلیل برای خریدهایی انجام می‌شود که به یکی از دارایی‌های بازار متصل باشند؛ خرید دارایی‌های دستی یا نقدی قابل مقایسه با تاریخچه بازار نیست.</p>
            </>
          ) : (
            <>
              <strong>{hasCurrentRates ? 'داده کافی برای محاسبه نتیجه خریدها وجود ندارد' : 'نرخ تازه بازار در دسترس نیست'}</strong>
              <p>{summary.unsupportedPurchaseCount > 0 ? `${formatNumber(summary.unsupportedPurchaseCount)} خرید به دلیل نبود نرخ فعلی معتبر یا اطلاعات کامل قابل محاسبه نیست. ` : ''}برای محاسبه مقایسه، نرخ امروز و تاریخچه معتبر دارایی‌ها لازم است.</p>
            </>
          )}
          <button className="secondary-button" type="button" onClick={onRefresh}><RefreshCw size={14} /> دریافت دوباره اطلاعات بازار</button>
        </section>
      )}

    </main>
  )
}
