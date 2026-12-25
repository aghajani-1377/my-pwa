import type { UserAsset } from '../types/asset'
import type { AssetTransaction } from '../types/transaction'
import type { AssetId, HistoricalPoint, HistoricalRateSeries, MarketRate } from '../types/market'
import { MARKET_ASSETS } from '../services/marketApi'

export const MAX_HISTORY_GAP_DAYS = 3

export interface HistoricalAlternativeResult {
  id: AssetId
  name: string
  unitLabel: string
  historicalDate: string
  dateGapDays: number
  quantity: number
  currentValueToman: number
  profitToman: number
  differenceFromActualToman: number
  historicalPriceEstimated: boolean
}

export interface HistoricalPurchaseInsight {
  transactionId: string
  assetId: AssetId
  assetName: string
  transactionDate: string
  transactionAmount: number
  transactionUnit: string
  purchaseSource: 'transaction' | 'opening-position'
  isEstimatedPurchase: boolean
  hasSubsequentSale: boolean
  investedToman: number
  actualCurrentValueToman: number
  actualProfitToman: number
  actualCurrentUnitPriceToman: number
  alternatives: HistoricalAlternativeResult[]
  omittedAlternativeCount: number
}

export interface HistoricalPurchaseComparisonSummary {
  insights: HistoricalPurchaseInsight[]
  marketPurchaseCount: number
  unsupportedPurchaseCount: number
  nonMarketPurchaseCount: number
}

const UNIT_LABELS: Record<AssetId, string> = {
  usd: 'دلار',
  eur: 'یورو',
  'gold-18k': 'گرم',
  'coin-emami': 'عدد',
  'silver-999': 'گرم',
  btc: 'BTC',
  usdt: 'تتر',
  xag: 'اونس نقره',
}

function parseUtcDay(value: string): number {
  return Date.parse(`${value}T00:00:00Z`)
}

function findHistoricalPoint(points: HistoricalPoint[] | undefined, targetDate: string): { point: HistoricalPoint; gapDays: number } | null {
  if (!points?.length || !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) return null
  const point = [...points].filter((item) => item.date <= targetDate).sort((a, b) => b.date.localeCompare(a.date))[0]
  if (!point) return null
  const gapDays = Math.round((parseUtcDay(targetDate) - parseUtcDay(point.date)) / 86_400_000)
  if (!Number.isFinite(gapDays) || gapDays < 0 || gapDays > MAX_HISTORY_GAP_DAYS) return null
  return { point, gapDays }
}

/** Returns null for a Toman-denominated quote, an FX asset id for a foreign quote,
 * and undefined when the unit is not recognized. Never silently assumes unknown units are Toman.
 */
function getQuoteFxAssetId(unit: string): AssetId | null | undefined {
  const normalized = unit.trim().toLocaleLowerCase('fa-IR')
  if (normalized.includes('تومان') || normalized.includes('ریال') || normalized.includes('irt')) return null
  if (normalized.includes('تتر') || normalized.includes('usdt')) return 'usdt'
  if (normalized.includes('دلار') || normalized.includes('usd')) return 'usd'
  if (normalized.includes('یورو') || normalized.includes('eur')) return 'eur'
  return undefined
}

function getCurrentTomanUnitPrice(
  assetId: AssetId,
  ratesById: Map<AssetId, MarketRate>,
  visited: Set<AssetId> = new Set(),
): number | null {
  if (visited.has(assetId)) return null
  const rate = ratesById.get(assetId)
  if (!rate || rate.stale || !Number.isFinite(rate.trendPrice) || rate.trendPrice <= 0) return null
  if (rate.displayUnit === 'تومان' && Number.isFinite(rate.price) && rate.price > 0) return rate.price

  const fxAssetId = getQuoteFxAssetId(rate.trendUnit)
  if (fxAssetId === null) return rate.trendPrice
  if (!fxAssetId || fxAssetId === assetId) return null

  const nextVisited = new Set(visited)
  nextVisited.add(assetId)
  const fxTomanPrice = getCurrentTomanUnitPrice(fxAssetId, ratesById, nextVisited)
  return fxTomanPrice && fxTomanPrice > 0 ? rate.trendPrice * fxTomanPrice : null
}

function getHistoricalTomanUnitPrice(
  assetId: AssetId,
  targetDate: string,
  ratesById: Map<AssetId, MarketRate>,
  historical: HistoricalRateSeries,
  visited: Set<AssetId> = new Set(),
): { price: number; date: string; gapDays: number; estimated?: boolean } | null {
  if (visited.has(assetId)) return null
  const rate = ratesById.get(assetId)
  const assetPoint = findHistoricalPoint(historical[assetId], targetDate)
  if (!rate) return null

  // NerkhAra publishes no direct daily history for local 999 silver. Use the
  // historical USD/oz silver benchmark (XAG) and the same-day USD/IRT series,
  // then convert troy ounces to grams. The UI explicitly marks this as an estimate.
  if (!assetPoint && assetId === 'silver-999') {
    const ouncePoint = findHistoricalPoint(historical.xag, targetDate)
    if (!ouncePoint) return null
    const usdToman = getHistoricalTomanUnitPrice('usd', ouncePoint.point.date, ratesById, historical, new Set([...visited, assetId]))
    if (!usdToman || usdToman.price <= 0) return null
    return {
      price: (ouncePoint.point.price * usdToman.price) / 31.1034768,
      date: ouncePoint.point.date,
      gapDays: ouncePoint.gapDays,
      estimated: true,
    }
  }

  if (!assetPoint || assetPoint.point.price <= 0) return null
  const fxAssetId = getQuoteFxAssetId(rate.trendUnit)
  if (fxAssetId === null) {
    return { price: assetPoint.point.price, date: assetPoint.point.date, gapDays: assetPoint.gapDays }
  }
  if (!fxAssetId || fxAssetId === assetId) return null

  const nextVisited = new Set(visited)
  nextVisited.add(assetId)
  const fxPrice = getHistoricalTomanUnitPrice(fxAssetId, assetPoint.point.date, ratesById, historical, nextVisited)
  if (!fxPrice || fxPrice.price <= 0) return null

  return {
    price: assetPoint.point.price * fxPrice.price,
    date: assetPoint.point.date,
    gapDays: assetPoint.gapDays,
    estimated: fxPrice.estimated,
  }
}

function resolveMarketAssetId(transaction: AssetTransaction, assetsById: Map<string, UserAsset>): AssetId | null {
  if (transaction.marketAssetId) return transaction.marketAssetId
  const linkedAsset = assetsById.get(transaction.assetId)
  if (linkedAsset?.category === 'market' && linkedAsset.marketAssetId) return linkedAsset.marketAssetId

  // Older records do not contain marketAssetId. An exact catalog-name match is a safe fallback.
  const normalizedName = transaction.assetName.trim().toLocaleLowerCase('fa-IR')
  const exactMatch = MARKET_ASSETS.find((asset) => asset.name.trim().toLocaleLowerCase('fa-IR') === normalizedName)
  return exactMatch?.id ?? null
}

export function buildHistoricalPurchaseComparisons(
  transactions: AssetTransaction[],
  assets: UserAsset[],
  rates: MarketRate[],
  historical: HistoricalRateSeries,
): HistoricalPurchaseComparisonSummary {
  const assetsById = new Map(assets.map((asset) => [asset.id, asset]))
  const ratesById = new Map(rates.map((rate) => [rate.id, rate]))
  const purchases = transactions.filter((transaction) => transaction.type === 'buy')
  const lots: Array<{
    id: string
    assetRecordId: string
    assetId: AssetId
    assetName: string
    date: string
    amount: number
    unit: string
    investedToman: number
    source: 'transaction' | 'opening-position'
    estimated: boolean
  }> = []
  let nonMarketPurchaseCount = 0

  for (const transaction of purchases) {
    const assetId = resolveMarketAssetId(transaction, assetsById)
    if (!assetId) {
      nonMarketPurchaseCount += 1
      continue
    }
    const investedToman = Number(transaction.totalValueToman) > 0
      ? transaction.totalValueToman
      : transaction.amount * transaction.unitPriceToman
    lots.push({
      id: transaction.id,
      assetRecordId: transaction.assetId,
      assetId,
      assetName: transaction.assetName,
      date: transaction.transactionDate,
      amount: transaction.amount,
      unit: transaction.unit,
      investedToman,
      source: 'transaction',
      estimated: false,
    })
  }

  // An asset added directly to the portfolio can itself represent an earlier purchase.
  // Preserve that opening lot separately so later buy/sell records do not overwrite its basis.
  for (const asset of assets) {
    if (asset.category !== 'market' || !asset.marketAssetId) continue
    const openingDate = asset.openingPurchaseDate ?? asset.purchaseDate
    let openingAmount = asset.openingAmount
    let openingCost = asset.openingCostBasisToman
    let openingEstimated = asset.openingCostBasisEstimated ?? asset.costBasisEstimated ?? true
    let reconstructed = false

    // Compatibility for assets created in earlier app versions, before the opening
    // snapshot existed. Reconstruct the starting position from the current holding
    // and recorded buys/sells, but only when sale cost-basis data is complete and the
    // asset has not been edited after its last recorded trade.
    if ((typeof openingAmount !== 'number' || typeof openingCost !== 'number') && asset.hasTrackedTransactions) {
      const assetTransactions = transactions.filter((transaction) => transaction.assetId === asset.id)
      const buys = assetTransactions.filter((transaction) => transaction.type === 'buy')
      const sells = assetTransactions.filter((transaction) => transaction.type === 'sell')
      const allSalesHaveCostBasis = sells.every((transaction) => typeof transaction.costBasisRemovedToman === 'number'
        && Number.isFinite(transaction.costBasisRemovedToman))
      const latestTradeCreatedAt = assetTransactions.reduce((latest, transaction) => transaction.createdAt > latest ? transaction.createdAt : latest, '')
      const wasEditedAfterLastTrade = Boolean(latestTradeCreatedAt && asset.updatedAt && asset.updatedAt > latestTradeCreatedAt)
      const reconstructedAmount = asset.amount
        - buys.reduce((sum, transaction) => sum + transaction.amount, 0)
        + sells.reduce((sum, transaction) => sum + transaction.amount, 0)
      const currentCostBasis = typeof asset.costBasisToman === 'number' ? asset.costBasisToman : 0
      const reconstructedCost = currentCostBasis
        - buys.reduce((sum, transaction) => sum + transaction.totalValueToman, 0)
        + sells.reduce((sum, transaction) => sum + (transaction.costBasisRemovedToman ?? 0), 0)
      if (openingDate && assetTransactions.length > 0 && allSalesHaveCostBasis && !wasEditedAfterLastTrade
        && reconstructedAmount > 0 && reconstructedCost > 0) {
        openingAmount = reconstructedAmount
        openingCost = reconstructedCost
        openingEstimated = true
        reconstructed = true
      }
    }

    if (!openingDate || !/^\d{4}-\d{2}-\d{2}$/.test(openingDate)
      || !Number.isFinite(openingAmount) || (openingAmount ?? 0) <= 0
      || !Number.isFinite(openingCost) || (openingCost ?? 0) <= 0) continue

    lots.push({
      id: `${reconstructed ? 'reconstructed-opening' : 'opening'}-${asset.id}`,
      assetRecordId: asset.id,
      assetId: asset.marketAssetId,
      assetName: asset.name,
      date: openingDate,
      amount: openingAmount as number,
      unit: asset.unit,
      investedToman: openingCost as number,
      source: 'opening-position',
      estimated: reconstructed || openingEstimated,
    })
  }

  const insights: HistoricalPurchaseInsight[] = []
  let unsupportedPurchaseCount = 0
  let marketPurchaseCount = 0

  for (const lot of lots) {
    marketPurchaseCount += 1
    const actualCurrentUnitPriceToman = getCurrentTomanUnitPrice(lot.assetId, ratesById)
    if (!actualCurrentUnitPriceToman || !Number.isFinite(lot.investedToman) || lot.investedToman <= 0
      || !Number.isFinite(lot.amount) || lot.amount <= 0
      || !/^\d{4}-\d{2}-\d{2}$/.test(lot.date)) {
      unsupportedPurchaseCount += 1
      continue
    }

    const actualCurrentValueToman = lot.amount * actualCurrentUnitPriceToman
    const actualProfitToman = actualCurrentValueToman - lot.investedToman
    const alternatives: HistoricalAlternativeResult[] = []

    for (const definition of MARKET_ASSETS) {
      if (definition.id === lot.assetId) continue
      const historicalUnitPrice = getHistoricalTomanUnitPrice(definition.id, lot.date, ratesById, historical)
      const currentUnitPriceToman = getCurrentTomanUnitPrice(definition.id, ratesById)
      if (!historicalUnitPrice || !currentUnitPriceToman || currentUnitPriceToman <= 0) continue

      const quantity = lot.investedToman / historicalUnitPrice.price
      const currentValueToman = quantity * currentUnitPriceToman
      if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(currentValueToman)) continue

      alternatives.push({
        id: definition.id,
        name: definition.name,
        unitLabel: UNIT_LABELS[definition.id],
        historicalDate: historicalUnitPrice.date,
        dateGapDays: historicalUnitPrice.gapDays,
        quantity,
        currentValueToman,
        profitToman: currentValueToman - lot.investedToman,
        differenceFromActualToman: currentValueToman - actualCurrentValueToman,
        historicalPriceEstimated: historicalUnitPrice.estimated === true,
      })
    }

    alternatives.sort((a, b) => b.currentValueToman - a.currentValueToman)

    insights.push({
      transactionId: lot.id,
      assetId: lot.assetId,
      assetName: lot.assetName || MARKET_ASSETS.find((item) => item.id === lot.assetId)?.name || 'دارایی بازار',
      transactionDate: lot.date,
      transactionAmount: lot.amount,
      transactionUnit: lot.unit,
      purchaseSource: lot.source,
      isEstimatedPurchase: lot.estimated,
      hasSubsequentSale: transactions.some((transaction) => transaction.assetId === lot.assetRecordId
        && transaction.type === 'sell' && transaction.transactionDate >= lot.date),
      investedToman: lot.investedToman,
      actualCurrentValueToman,
      actualProfitToman,
      actualCurrentUnitPriceToman,
      alternatives,
      omittedAlternativeCount: Math.max(0, MARKET_ASSETS.length - 1 - alternatives.length),
    })
  }

  insights.sort((a, b) => b.transactionDate.localeCompare(a.transactionDate))
  return { insights, marketPurchaseCount, unsupportedPurchaseCount, nonMarketPurchaseCount }
}
