import type {
  AssetId,
  MarketAssetDefinition,
  MarketRate,
  NerkharaItem,
  NerkharaResponse,
  HistoricalPoint,
  HistoricalRateSeries,
  NerkharaHistoryResponse,
} from '../types/market'

const API_BASE_URL = 'https://nerkhara.com/api/v1'
const API_URL = `${API_BASE_URL}/latest.json`
const TIMEOUT_MS = 15_000

export const MARKET_ASSETS: MarketAssetDefinition[] = [
  { id: 'usd', name: 'دلار آزاد', symbol: 'USD', description: 'هر دلار آمریکا' },
  { id: 'eur', name: 'یورو', symbol: 'EUR', description: 'هر یورو' },
  { id: 'gold-18k', name: 'طلای ۱۸ عیار', symbol: '18K', description: 'هر گرم' },
  { id: 'coin-emami', name: 'سکه امامی', symbol: 'COIN', description: 'هر قطعه' },
  { id: 'silver-999', name: 'نقره ۹۹۹', symbol: 'AG', description: 'هر گرم' },
  { id: 'btc', name: 'بیت‌کوین', symbol: 'BTC', description: 'هر واحد' },
  { id: 'usdt', name: 'تتر', symbol: 'USDT', description: 'هر تتر' },
]

function asFiniteNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function normalizeRate(definition: MarketAssetDefinition, item: NerkharaItem): MarketRate | null {
  const price = item.id === 'btc'
    ? asFiniteNumber(item.price_irt) ?? asFiniteNumber(item.price)
    : asFiniteNumber(item.price)

  if (price === null) return null

  let displayUnit = item.unit || ''
  let secondary: string | undefined
  const globalPrice = asFiniteNumber(item.price)
  const trendPrice = item.id === 'btc' ? globalPrice ?? price : price
  const trendUnit = item.id === 'btc'
    ? item.unit === 'USD' ? 'دلار' : item.unit === 'USDT' ? 'تتر' : displayUnit
    : item.unit === 'IRT' ? 'تومان' : item.unit === 'USD' ? 'دلار' : item.unit === 'USDT' ? 'تتر' : displayUnit

  if (item.id === 'btc' && asFiniteNumber(item.price_irt) !== null) {
    displayUnit = 'تومان'
    if (globalPrice !== null) secondary = `قیمت جهانی: ${globalPrice.toLocaleString('fa-IR')} ${item.unit === 'USD' ? 'دلار' : 'تتر'}`
  } else if (item.unit === 'IRT') {
    displayUnit = 'تومان'
  } else if (item.unit === 'USDT') {
    displayUnit = 'تتر'
  } else if (item.unit === 'USD') {
    displayUnit = 'دلار'
  }

  const change = asFiniteNumber(item.change_pct)

  return {
    id: definition.id,
    name: definition.name,
    symbol: definition.symbol,
    price,
    displayUnit,
    trendPrice,
    trendUnit,
    secondary,
    changePercent: change,
    low24h: asFiniteNumber(item.low_24h),
    high24h: asFiniteNumber(item.high_24h),
    spreadPercent: asFiniteNumber(item.spread_pct),
    sourcesCount: typeof item.sources === 'number' && Number.isFinite(item.sources) ? item.sources : null,
    stale: item.stale === true,
    updatedAt: item.updated_utc ?? null,
  }
}

export async function fetchLatestRates(signal?: AbortSignal): Promise<{
  rates: MarketRate[]
  generatedAt: string | null
  missing: AssetId[]
}> {
  const controller = new AbortController()
  const timeoutId = window.setTimeout(() => controller.abort(), TIMEOUT_MS)
  const forwardAbort = () => controller.abort()
  signal?.addEventListener('abort', forwardAbort)

  try {
    const response = await fetch(API_URL, {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })

    if (!response.ok) {
      throw new Error(`پاسخ سرویس موفق نبود. کد وضعیت: ${response.status}`)
    }

    const payload = await response.json() as Partial<NerkharaResponse>
    if (!payload || !Array.isArray(payload.items)) {
      throw new Error('ساختار پاسخ نرخ‌آرا معتبر نیست؛ فهرست items دریافت نشد.')
    }

    const byId = new Map(payload.items.map((item) => [item.id, item]))
    const rates = MARKET_ASSETS.flatMap((definition) => {
      const item = byId.get(definition.id)
      if (!item) return []
      const normalized = normalizeRate(definition, item)
      return normalized ? [normalized] : []
    })

    const missing = MARKET_ASSETS
      .filter((definition) => !byId.has(definition.id))
      .map((definition) => definition.id)

    return {
      rates,
      generatedAt: payload.generated_utc ?? null,
      missing,
    }
  } finally {
    window.clearTimeout(timeoutId)
    signal?.removeEventListener('abort', forwardAbort)
  }
}

export function parseApiDate(value: string | null): Date | null {
  if (!value) return null
  const normalized = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value}Z`
  const date = new Date(normalized)
  return Number.isNaN(date.getTime()) ? null : date
}


/** Fetch daily historical observations for the recommendation analysis.
 * NerkhAra documents the JSON shape as points: [[date, price], ...].
 */
export async function fetchHistoricalRates(ids: AssetId[]): Promise<{
  series: HistoricalRateSeries
  failed: AssetId[]
}> {
  const results = await Promise.all(ids.map(async (id) => {
    const controller = new AbortController()
    const timeoutId = window.setTimeout(() => controller.abort(), TIMEOUT_MS)
    try {
      const response = await fetch(`${API_BASE_URL}/history/${id}.json`, {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      })
      if (!response.ok) throw new Error(`تاریخچه ${id} دریافت نشد (${response.status}).`)
      const payload = await response.json() as NerkharaHistoryResponse
      if (!Array.isArray(payload.points)) throw new Error(`ساختار تاریخچه ${id} معتبر نیست.`)

      const points: HistoricalPoint[] = payload.points.flatMap((point) => {
        if (!Array.isArray(point) || point.length < 2) return []
        const [date, rawPrice] = point
        const price = Number(rawPrice)
        if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(price) || price <= 0) return []
        return [{ date, price }]
      }).sort((a, b) => a.date.localeCompare(b.date))

      if (points.length < 2) throw new Error(`داده تاریخی کافی برای ${id} موجود نیست.`)
      return { id, points, failed: false as const }
    } catch {
      return { id, points: [] as HistoricalPoint[], failed: true as const }
    } finally {
      window.clearTimeout(timeoutId)
    }
  }))

  const series: HistoricalRateSeries = {}
  const failed: AssetId[] = []
  for (const result of results) {
    if (result.failed) failed.push(result.id)
    else series[result.id] = result.points
  }
  return { series, failed }
}
