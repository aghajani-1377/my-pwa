import { CircleAlert, RefreshCw } from 'lucide-react'
import type { MarketRate } from '../types/market'
import { formatNumber, formatRelativeChange } from '../utils/format'
import SectionTitle from './SectionTitle'

const assetImages: Record<MarketRate['id'], string> = {
  usd: 'https://flagcdn.com/w80/us.png',
  eur: 'https://flagcdn.com/w80/eu.png',
  'gold-18k': 'https://images.unsplash.com/photo-1610375461246-83df859d849d?w=96&h=96&fit=crop',
  'coin-emami': 'https://images.unsplash.com/photo-1605792657660-596af9009e82?w=96&h=96&fit=crop',
  'silver-999': 'https://images.unsplash.com/photo-1610375461369-d613b4a2e8a4?w=96&h=96&fit=crop',
  btc: 'https://assets.coingecko.com/coins/images/1/large/bitcoin.png',
  usdt: 'https://assets.coingecko.com/coins/images/325/large/Tether.png',
  xag: 'https://images.unsplash.com/photo-1610375461369-d613b4a2e8a4?w=96&h=96&fit=crop',
}

interface MarketRatesProps {
  rates: MarketRate[]
  loading: boolean
  error: string | null
  onRefresh: () => void
}

export default function MarketRates({ rates, loading, error, onRefresh }: MarketRatesProps) {
  return (
    <section className="market-section">
      <SectionTitle
        title="قیمت‌های بازار"
        action={(
          <button className="icon-action" onClick={onRefresh} disabled={loading} type="button" aria-label="به‌روزرسانی قیمت‌ها">
            <RefreshCw size={17} className={loading ? 'spin' : ''} />
          </button>
        )}
      />

      {loading && rates.length === 0 && (
        <div className="market-state"><span className="loader-dot" /> در حال دریافت قیمت‌ها…</div>
      )}

      {error && (
        <div className="inline-alert" role="alert">
          <CircleAlert size={18} />
          <span>{error}</span>
        </div>
      )}

      {!loading && !error && rates.length === 0 && (
        <div className="market-state">فعلاً قیمتی برای نمایش دریافت نشده است.</div>
      )}

      {rates.length > 0 && (
        <div className="market-list">
          {rates.map((rate) => {
            const positive = rate.changePercent !== null && rate.changePercent > 0
            const negative = rate.changePercent !== null && rate.changePercent < 0
            return (
              <article className="market-row" key={rate.id}>
                <div className="market-asset-name">
                  <span className={`asset-symbol symbol-${rate.id}`}>
                    <img src={assetImages[rate.id]} alt="" loading="lazy" onError={(event) => { event.currentTarget.style.display = 'none' }} />
                  </span>
                  <div>
                    <strong>{rate.name}</strong>
                    <small>{rate.symbol}</small>
                  </div>
                </div>
                <div className="market-price-wrap">
                  <strong className="market-price">{formatNumber(rate.price)}</strong>
                  <span className="market-unit">{rate.displayUnit}</span>
                  {rate.secondary && <small className="market-secondary">{rate.secondary}</small>}
                </div>
                <div className={`market-change ${positive ? 'positive' : negative ? 'negative' : ''}`}>
                  <span>{formatRelativeChange(rate.changePercent)}</span>
                </div>
              </article>
            )
          })}
        </div>
      )}

    </section>
  )
}
