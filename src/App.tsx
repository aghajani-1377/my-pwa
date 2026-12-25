import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, BarChart3, GitCompareArrows, History, Lightbulb, ReceiptText, Wallet } from 'lucide-react'
import BottomNavigation, { type AppSection } from './components/BottomNavigation'
import Dashboard from './components/Dashboard'
import AssetsPage from './components/AssetsPage'
import { AssetActivityHistoryPage, TransactionHistoryPage } from './components/HistoryPages'
import { getAssets, getTransactions } from './services/assetStorage'
import type { UserAsset } from './types/asset'
import type { AssetTransaction } from './types/transaction'
import { fetchHistoricalRates, fetchLatestRates, MARKET_ASSETS } from './services/marketApi'
import type { HistoricalRateSeries, MarketRate } from './types/market'
import type { CashFlowTransactionType } from './types/cashFlow'
import CashFlowTransactionModal from './components/CashFlowTransactionModal'
import InvestmentSuggestionsPage from './components/InvestmentSuggestionsPage'
import HistoricalComparisonPage from './components/HistoricalComparisonPage'

const sectionInfo: Record<Exclude<AppSection, 'home'>, { title: string; description: string; Icon: typeof Wallet }> = {
  assets: { title: 'دارایی‌های من', description: 'ثبت و مدیریت دارایی‌ها و معاملات.', Icon: Wallet },
  market: { title: 'بازار', description: 'نمای کامل قیمت‌ها و تاریخچه بازار در این بخش قرار می‌گیرد.', Icon: BarChart3 },
  compare: { title: 'مقایسه تاریخی', description: 'مقایسه نتیجه خریدهای قبلی با دارایی‌های جایگزین بازار.', Icon: GitCompareArrows },
  suggestions: { title: 'تحلیل و پیشنهادها', description: 'بررسی روند بازار، ریسک و ترکیب سبد دارایی.', Icon: Lightbulb },
  'transaction-history': { title: 'سوابق معاملات', description: 'فهرست کامل خریدها و فروش‌های ثبت‌شده.', Icon: ReceiptText },
  'asset-history': { title: 'تاریخچه دارایی‌ها', description: 'فهرست تغییرات ثبت‌شده برای دارایی‌ها.', Icon: History },
}

export default function App() {
  const [activeSection, setActiveSection] = useState<AppSection>('home')
  const [rates, setRates] = useState<MarketRate[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [assets, setAssets] = useState<UserAsset[]>([])
  const [transactions, setTransactions] = useState<AssetTransaction[]>([])
  const [cashFlowModalType, setCashFlowModalType] = useState<CashFlowTransactionType | null>(null)
  const [historicalRates, setHistoricalRates] = useState<HistoricalRateSeries>({})
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [historyAttempted, setHistoryAttempted] = useState(false)

  const refreshRates = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await fetchLatestRates()
      setRates(result.rates)
      if (result.rates.length === 0) {
        setError('اتصال برقرار شد، اما نرخ‌های موردنیاز در پاسخ سرویس پیدا نشدند.')
      } else if (result.missing.length > 0) {
        setError(`برخی نرخ‌ها در پاسخ فعلی موجود نبودند: ${result.missing.join('، ')}`)
      }
    } catch (caught) {
      const message = caught instanceof Error
        ? caught.name === 'AbortError'
          ? 'درخواست دریافت قیمت پس از ۱۵ ثانیه بدون پاسخ ماند.'
          : caught instanceof TypeError
            ? 'ارتباط با سرویس برقرار نشد. اینترنت یا محدودیت CORS را بررسی کن.'
            : caught.message
        : 'دریافت قیمت‌ها ناموفق بود.'
      setError(message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.all([getAssets(), getTransactions()])
      .then(([nextAssets, nextTransactions]) => { setAssets(nextAssets); setTransactions(nextTransactions) })
      .catch(() => undefined)
  }, [activeSection])

  useEffect(() => {
    void refreshRates()
    const intervalId = window.setInterval(() => void refreshRates(), 10 * 60 * 1000)
    return () => window.clearInterval(intervalId)
  }, [refreshRates])

  const refreshHistory = useCallback(async () => {
    setHistoryAttempted(true)
    setHistoryLoading(true)
    setHistoryError(null)
    try {
      const result = await fetchHistoricalRates([...MARKET_ASSETS.map((asset) => asset.id), 'xag'])
      setHistoricalRates(result.series)
      if (Object.keys(result.series).length === 0) {
        setHistoryError('دریافت تاریخچه قیمت‌ها ناموفق بود. اتصال اینترنت را بررسی و دوباره تلاش کن.')
      } else {
        const relevantFailures = result.failed.filter((id) => id !== 'silver-999')
        if (relevantFailures.length > 0) {
          setHistoryError(`تاریخچه برخی دارایی‌ها دریافت نشد: ${relevantFailures.join('، ')}. تحلیل دارایی‌های دیگر همچنان نمایش داده می‌شود.`)
        }
      }
    } catch {
      setHistoryError('دریافت تاریخچه قیمت‌ها ناموفق بود. دوباره تلاش کن.')
    } finally {
      setHistoryLoading(false)
    }
  }, [])

  useEffect(() => {
    if ((activeSection === 'suggestions' || activeSection === 'compare') && !historyAttempted) void refreshHistory()
  }, [activeSection, historyAttempted, refreshHistory])

  const pageInfo = activeSection === 'home' ? null : sectionInfo[activeSection]
  const bottomNavigationSection = activeSection === 'transaction-history' || activeSection === 'asset-history' ? 'assets' : activeSection

  return (
    <div className="app-shell">
      <div className="app-container">
        <header className="app-header">
          {pageInfo ? (
            <button className="back-button" onClick={() => setActiveSection(activeSection === 'transaction-history' || activeSection === 'asset-history' ? 'assets' : 'home')} type="button" aria-label="بازگشت">
              <ArrowRight size={19} />
            </button>
          ) : (
            <div className="brand-mark"><span className="brand-symbol">م</span></div>
          )}
          <div className="brand-copy">
            <strong>رها</strong>
            <span>مدیریت دارایی شخصی</span>
          </div>
          <div className="header-spacer" />
          <div className="connection-state"><span className={rates.length > 0 ? 'connection-dot online' : 'connection-dot'} />{rates.length > 0 ? 'اتصال بازار' : 'در انتظار اتصال'}</div>
        </header>

        {activeSection === 'home' ? (
          <Dashboard
            rates={rates}
            loading={loading}
            error={error}
            onRefreshRates={() => void refreshRates()}
            onNavigate={setActiveSection}
            assets={assets}
            transactions={transactions}
            onAddCashFlowTransaction={setCashFlowModalType}
          />
        ) : activeSection === 'assets' ? (
          <AssetsPage rates={rates} onNavigate={setActiveSection} />
        ) : activeSection === 'transaction-history' ? (
          <TransactionHistoryPage />
        ) : activeSection === 'asset-history' ? (
          <AssetActivityHistoryPage />
        ) : activeSection === 'compare' ? (
          <HistoricalComparisonPage
            assets={assets}
            transactions={transactions}
            rates={rates}
            historical={historicalRates}
            loading={historyLoading}
            error={historyError || error}
            onRefresh={() => { void refreshRates(); void refreshHistory() }}
          />
        ) : activeSection === 'suggestions' ? (
          <InvestmentSuggestionsPage
            assets={assets}
            rates={rates}
            historical={historicalRates}
            loading={historyLoading}
            error={historyError || error}
            onRefresh={() => { void refreshRates(); void refreshHistory() }}
          />
        ) : (
          <main className="coming-soon panel">
            {pageInfo && <pageInfo.Icon size={34} strokeWidth={1.6} />}
            <h1>{pageInfo?.title}</h1>
            <p>{pageInfo?.description}</p>
            <button className="secondary-button" type="button" onClick={() => setActiveSection('home')}>بازگشت به داشبورد</button>
          </main>
        )}

        {cashFlowModalType && <CashFlowTransactionModal
          initialType={cashFlowModalType}
          onClose={() => setCashFlowModalType(null)}
          onSaved={() => setCashFlowModalType(null)}
        />}

        <footer className="app-footer">قیمت‌ها و تاریخچه بازار از <a href="https://nerkhara.com/api/" target="_blank" rel="noreferrer">نرخ‌آرا</a> دریافت می‌شوند؛ داده‌ها ممکن است با تأخیر همراه باشند.</footer>
      </div>
      <BottomNavigation active={bottomNavigationSection} onChange={setActiveSection} />
    </div>
  )
}
