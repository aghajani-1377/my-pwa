import { ArrowDownLeft, ArrowLeft, ArrowUpLeft, Plus, WalletCards } from 'lucide-react'
import type { MarketRate } from '../types/market'
import MarketRates from './MarketRates'
import { formatToman } from '../utils/format'
import type { AssetTransaction } from '../types/transaction'
import type { CashFlowTransactionType } from '../types/cashFlow'
import { calculatePortfolioPerformance } from '../utils/performance'
import type { UserAsset } from '../types/asset'

interface DashboardProps {
  rates: MarketRate[]
  loading: boolean
  error: string | null
  onRefreshRates: () => void
  onNavigate: (section: 'assets' | 'compare' | 'suggestions') => void
  assets: UserAsset[]
  transactions: AssetTransaction[]
  onAddCashFlowTransaction: (type: CashFlowTransactionType) => void
}

export default function Dashboard({ rates, loading, error, onRefreshRates, onNavigate, assets, transactions, onAddCashFlowTransaction }: DashboardProps) {
  const totalAssetsValue = calculatePortfolioPerformance(assets, transactions, rates).currentValueToman
  return (
    <div className="dashboard-content">

      <section className="total-assets-card">
        <div className="total-assets-copy">
          <div className="total-assets-heading">
            <span className="card-kicker">مجموع ارزش دارایی‌های شما</span>
            <button className="text-link-action" onClick={() => onNavigate('assets')} type="button">
              مشاهده همه <ArrowLeft size={15} />
            </button>
          </div>
          <strong className="total-value">{formatToman(totalAssetsValue)}</strong>
          <span className="total-note">{assets.length ? `${assets.length.toLocaleString('fa-IR')} دارایی ثبت‌شده` : 'هنوز دارایی‌ای ثبت نکرده‌ای.'}</span>
          <div className="total-actions">
            <button className="primary-button" onClick={() => onNavigate('assets')} type="button"><Plus size={16} /> افزودن دارایی</button>
          </div>
        </div>
        <div className="total-icon"><WalletCards size={36} strokeWidth={1.7} /></div>
      </section>

      <div className="cashflow-actions dashboard-cashflow-actions">
        <button className="cashflow-action income" type="button" onClick={() => onAddCashFlowTransaction('income')}><Plus size={15} /> ثبت درآمد</button>
        <button className="cashflow-action expense" type="button" onClick={() => onAddCashFlowTransaction('expense')}><Plus size={15} /> ثبت هزینه</button>
      </div>

      <MarketRates
        rates={rates}
        loading={loading}
        error={error}
        onRefresh={onRefreshRates}
      />

    </div>
  )
}
