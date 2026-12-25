import { useMemo, useState } from 'react'
import { AlertTriangle, ArrowRight, ArrowUp, ArrowDown, ChevronLeft, CircleAlert, Info, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react'
import type { UserAsset } from '../types/asset'
import type { HistoricalRateSeries, MarketRate } from '../types/market'
import { formatDateTime, formatNumber, formatToman } from '../utils/format'
import { parseApiDate } from '../services/marketApi'
import { buildAssetRecommendations, type AssetRecommendation } from '../utils/recommendations'

interface InvestmentSuggestionsPageProps {
  assets: UserAsset[]
  rates: MarketRate[]
  historical: HistoricalRateSeries
  loading: boolean
  error: string | null
  onRefresh: () => void
}

function percent(value: number | null): string {
  if (value === null) return 'داده کافی نیست'
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return `${sign}${formatNumber(Math.abs(value), 2)}٪`
}

function riskLabel(risk: AssetRecommendation['risk']): string {
  if (risk === 'low') return 'کم'
  if (risk === 'medium') return 'متوسط'
  if (risk === 'high') return 'زیاد'
  return 'نامشخص'
}

function priorityLabel(priority: AssetRecommendation['priority']): string {
  if (priority === 'high') return 'اولویت بررسی بالا'
  if (priority === 'medium') return 'اولویت بررسی متوسط'
  if (priority === 'low') return 'اولویت بررسی پایین'
  return 'امتیاز موجود نیست'
}

function confidenceLabel(confidence: AssetRecommendation['confidence']): string {
  if (confidence === 'high') return 'اطمینان داده: خوب'
  if (confidence === 'medium') return 'اطمینان داده: متوسط'
  return 'اطمینان داده: محدود'
}

function TrendValue({ value }: { value: number | null }) {
  if (value === null) return <span className="suggestion-stat-value muted">—</span>
  const Icon = value > 0 ? ArrowUp : value < 0 ? ArrowDown : null
  return (
    <span className={`suggestion-stat-value ${value > 0 ? 'positive' : value < 0 ? 'negative' : 'neutral'}`}>
      {Icon && <Icon size={12} />}{percent(value)}
    </span>
  )
}

function ScoreChart({ score, size = 'small' }: { score: number | null; size?: 'small' | 'large' }) {
  const radius = 21
  const circumference = 2 * Math.PI * radius
  const progress = score === null ? 0 : Math.max(0, Math.min(100, score))
  return (
    <span className={`suggestion-score-chart ${size}`} role="img" aria-label={score === null ? 'امتیاز در دسترس نیست' : `امتیاز ${score} از ۱۰۰`}>
      <svg viewBox="0 0 52 52" aria-hidden="true">
        <circle className="suggestion-score-chart-track" cx="26" cy="26" r={radius} />
        <circle
          className="suggestion-score-chart-progress"
          cx="26"
          cy="26"
          r={radius}
          strokeDasharray={`${circumference * progress / 100} ${circumference}`}
        />
      </svg>
      <strong>{score === null ? '—' : formatNumber(score, 0)}</strong>
    </span>
  )
}

function RiskTag({ risk }: { risk: AssetRecommendation['risk'] }) {
  return <span className={`suggestion-risk risk-${risk}`}><span className="suggestion-risk-dot" />ریسک {riskLabel(risk)}</span>
}

function PriorityTag({ priority }: { priority: AssetRecommendation['priority'] }) {
  return <span className={`suggestion-priority priority-${priority ?? 'none'}`}>{priorityLabel(priority)}</span>
}

function RecommendationCard({ item, onOpen }: { item: AssetRecommendation; onOpen: () => void }) {
  return (
    <button className="suggestion-summary-row" type="button" onClick={onOpen} aria-label={`مشاهده تحلیل ${item.name}`}>
      <span className="suggestion-summary-copy">
        <span className="suggestion-summary-heading">
          <strong>{item.name}</strong>
          <RiskTag risk={item.risk} />
        </span>
        <span className="suggestion-summary-scoreline">
          <span className="suggestion-summary-score">
            <small>امتیاز اولویت بررسی</small>
            <strong>{item.score === null ? '—' : `${formatNumber(item.score, 0)} از ۱۰۰`}</strong>
          </span>
          <PriorityTag priority={item.priority} />
        </span>
      </span>
      <ScoreChart score={item.score} />
      <ChevronLeft className="suggestion-summary-arrow" size={17} />
    </button>
  )
}

function RecommendationDetailPage({ item, onBack }: { item: AssetRecommendation; onBack: () => void }) {
  const hasHolding = item.holdingValueToman > 0
  const priceText = item.displayUnit === 'تومان'
    ? formatToman(item.currentPrice)
    : `${formatNumber(item.currentPrice)} ${item.displayUnit}`

  return (
    <main className="suggestion-detail-page">
      <button className="suggestion-detail-back" onClick={onBack} type="button">
        <ArrowRight size={17} /> بازگشت به پیشنهادها
      </button>

      <section className="suggestion-detail-heading">
        <div className="suggestion-detail-title-copy">
          <span className="card-kicker">بررسی دارایی بازار</span>
          <h1>{item.name}</h1>
          <p>{item.symbol} · {priceText} برای هر واحد</p>
        </div>
        <RiskTag risk={item.risk} />
      </section>

      <section className="suggestion-detail-score" aria-label="امتیاز اولویت بررسی">
        <div className="suggestion-detail-score-chart-wrap">
          <ScoreChart score={item.score} size="large" />
          <span>امتیاز از ۱۰۰</span>
        </div>
        <div className="suggestion-detail-score-copy">
          <span className="suggestion-kicker">امتیاز اولویت بررسی</span>
          <strong>{item.score === null ? '—' : formatNumber(item.score, 0)}</strong>
          <PriorityTag priority={item.priority} />
          <p>{item.score === null ? 'برای محاسبه امتیاز، داده تاریخی کافی یا نرخ تازه در دسترس نیست.' : 'این امتیاز فقط اولویت بررسی دارایی را نشان می‌دهد و پیش‌بینی بازده نیست.'}</p>
        </div>
      </section>

      <section className="suggestion-detail-section">
        <div className="suggestion-detail-section-heading"><TrendingUp size={16} /><h2>دلایل امتیاز</h2></div>
        {item.reasons.length > 0 ? (
          <ul className="suggestion-detail-list reasons-list">{item.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
        ) : <p className="suggestion-detail-muted">دلیل مشخصی برای این امتیاز ثبت نشده است.</p>}
      </section>

      <section className="suggestion-detail-section">
        <div className="suggestion-detail-section-heading caution-heading"><AlertTriangle size={16} /><h2>دلایل احتیاط</h2></div>
        {item.cautions.length > 0 ? (
          <ul className="suggestion-detail-list cautions-list">{item.cautions.map((caution) => <li key={caution}>{caution}</li>)}</ul>
        ) : <p className="suggestion-detail-muted">مورد احتیاط مشخصی ثبت نشده است.</p>}
      </section>

      <section className="suggestion-detail-section">
        <div className="suggestion-detail-section-heading"><TrendingDown size={16} /><h2>شاخص‌های بازار و سبد</h2></div>
        <div className="suggestion-stats-grid detail-stats-grid">
          <div className="suggestion-stat"><span>تغییر ۷ روز</span><TrendValue value={item.change7d} /></div>
          <div className="suggestion-stat"><span>تغییر ۳۰ روز</span><TrendValue value={item.change30d} /></div>
          <div className="suggestion-stat"><span>تغییر ۲۴ ساعت</span><TrendValue value={item.change24h} /></div>
          <div className="suggestion-stat"><span>نوسان روزانه</span><strong>{item.dailyVolatility30d === null ? '—' : `${formatNumber(item.dailyVolatility30d, 2)}٪`}</strong></div>
        </div>
        <div className="suggestion-detail-portfolio">
          <div><span>{hasHolding ? 'ارزش فعلی در سبد' : 'وضعیت در سبد'}</span><strong>{hasHolding ? formatToman(item.holdingValueToman) : 'این دارایی ثبت نشده است'}</strong></div>
          <div><span>سهم از کل سبد</span><strong>{item.portfolioShare === null ? '—' : `${formatNumber(item.portfolioShare, 1)}٪`}</strong></div>
          <div><span>مبنای روند</span><strong>{item.trendUnit}</strong></div>
        </div>
      </section>

      <section className="suggestion-detail-footer">
        <span>{confidenceLabel(item.confidence)} · {formatNumber(item.historyCount, 0)} نقطه تاریخی</span>
        <span>آخرین نرخ: {formatDateTime(parseApiDate(item.updatedAt))}</span>
      </section>
    </main>
  )
}

export default function InvestmentSuggestionsPage({ assets, rates, historical, loading, error, onRefresh }: InvestmentSuggestionsPageProps) {
  const [selectedAssetId, setSelectedAssetId] = useState<AssetRecommendation['assetId'] | null>(null)
  const recommendations = useMemo(() => buildAssetRecommendations(assets, rates, historical), [assets, rates, historical])
  const selectedRecommendation = recommendations.find((item) => item.assetId === selectedAssetId)

  if (selectedRecommendation) {
    return <RecommendationDetailPage item={selectedRecommendation} onBack={() => setSelectedAssetId(null)} />
  }

  return (
    <main className="suggestions-page">
      <header className="page-section-heading suggestions-page-heading">
        <h1>پیشنهادهای قابل بررسی</h1>
        <button className="icon-action suggestions-refresh" onClick={onRefresh} disabled={loading} type="button" aria-label="به‌روزرسانی تحلیل">
          <RefreshCw size={17} className={loading ? 'spin' : ''} />
        </button>
      </header>

      <section className="suggestions-disclaimer panel">
        <Info size={17} />
        <p>این بخش ابزار کمکی برای بررسی بازار است، نه توصیه قطعی خرید یا فروش. امتیازها بر اساس قواعد شفاف همین اپ محاسبه می‌شوند و بازده آینده را پیش‌بینی یا تضمین نمی‌کنند.</p>
      </section>

      {error && <div className="inline-alert" role="alert"><CircleAlert size={18} /><span>{error}</span></div>}
      {loading && <div className="market-state"><span className="loader-dot" /> در حال دریافت تاریخچه روزانه برای تحلیل…</div>}

      {recommendations.length > 0 ? (
        <section className="suggestion-list">
          <div className="suggestion-list-heading">
            <div><h2>بررسی دارایی‌های بازار</h2><p>برای مشاهده جزئیات هر دارایی، روی ردیف آن بزن.</p></div>
            <span>{formatNumber(recommendations.length)} دارایی</span>
          </div>
          <div className="suggestion-summary-list">
            {recommendations.map((item) => (
              <RecommendationCard item={item} key={item.assetId} onOpen={() => setSelectedAssetId(item.assetId)} />
            ))}
          </div>
        </section>
      ) : !loading && (
        <section className="suggestions-empty panel">
          <TrendingDown size={25} />
          <strong>نرخ‌های بازار در دسترس نیستند</strong>
          <p>برای تحلیل، ابتدا باید قیمت‌های معتبر از سرویس بازار دریافت شوند.</p>
          <button className="secondary-button" type="button" onClick={onRefresh}>تلاش دوباره</button>
        </section>
      )}

      <section className="suggestions-method panel">
        <h2>امتیازها چطور محاسبه می‌شوند؟</h2>
        <ul>
          <li>روند قیمت: بازده ۷ روزه با وزن ۵۵٪ و بازده ۳۰ روزه با وزن ۴۵٪ از بخش روند امتیاز را می‌سازند.</li>
          <li>ریسک: نوسان روزانه ۳۰ روز اخیر، تغییر ۲۴ ساعته، اختلاف منابع و قدیمی بودن نرخ، امتیاز را کاهش می‌دهند.</li>
          <li>ترکیب سبد: تمرکز بیش از حد روی یک دارایی امتیاز بررسی آن را کم می‌کند؛ دارایی ثبت‌نشده فقط یک امتیاز تنوع محدود می‌گیرد.</li>
          <li>امتیاز بالاتر یعنی اولویت بیشتر برای بررسی، نه بازده بیشتر یا احتمال قطعی سود.</li>
        </ul>
        <p className="suggestions-source">منبع قیمت و تاریخچه: <a href="https://nerkhara.com/api/" target="_blank" rel="noreferrer">نرخ‌آرا</a>. داده‌ها نرخ‌های بازار آزاد تهران هستند و ممکن است با تأخیر یا اختلاف منبع همراه باشند.</p>
      </section>
    </main>
  )
}
