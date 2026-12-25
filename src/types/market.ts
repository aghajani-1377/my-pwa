export type AssetId =
  | 'usd'
  | 'eur'
  | 'gold-18k'
  | 'coin-emami'
  | 'silver-999'
  | 'btc'
  | 'usdt'
  | 'xag'

export interface MarketAssetDefinition {
  id: AssetId
  name: string
  symbol: string
  description: string
}

export interface NerkharaItem {
  id: string
  price: number | string
  unit?: string
  price_irt?: number | string | null
  change_pct?: number | string | null
  low_24h?: number | string | null
  high_24h?: number | string | null
  spread_pct?: number | string | null
  sources?: number | null
  stale?: boolean
  updated_utc?: string
}

export interface MarketRate {
  id: AssetId
  name: string
  symbol: string
  price: number
  displayUnit: string
  /** Price basis that matches the historical series. For BTC this is the global USD price. */
  trendPrice: number
  trendUnit: string
  secondary?: string
  changePercent: number | null
  low24h: number | null
  high24h: number | null
  spreadPercent: number | null
  sourcesCount: number | null
  stale: boolean
  updatedAt: string | null
}

export interface NerkharaResponse {
  generated_utc?: string
  items: NerkharaItem[]
}

export interface HistoricalPoint {
  date: string
  price: number
}

export type HistoricalRateSeries = Partial<Record<AssetId, HistoricalPoint[]>>

export interface NerkharaHistoryResponse {
  points?: Array<[string, number | string]>
}
