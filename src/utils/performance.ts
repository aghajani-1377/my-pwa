import type { UserAsset } from '../types/asset'
import type { AssetTransaction } from '../types/transaction'
import type { MarketRate } from '../types/market'


export interface CostBasisTransactionResult {
  costBasisAfterToman: number
  costBasisRemovedToman: number
  realizedProfitLossToman: number
}

export function calculateCostBasisAfterTransaction(input: {
  type: 'buy' | 'sell'
  currentCostBasisToman: number
  currentAmount: number
  transactionAmount: number
  transactionValueToman: number
}): CostBasisTransactionResult {
  const currentBasis = Math.max(0, input.currentCostBasisToman)
  if (input.type === 'buy') {
    return {
      costBasisAfterToman: currentBasis + input.transactionValueToman,
      costBasisRemovedToman: 0,
      realizedProfitLossToman: 0,
    }
  }
  const averageCostPerUnit = input.currentAmount > 0 ? currentBasis / input.currentAmount : 0
  const costBasisRemovedToman = Math.min(currentBasis, averageCostPerUnit * input.transactionAmount)
  return {
    costBasisAfterToman: Math.max(0, currentBasis - costBasisRemovedToman),
    costBasisRemovedToman,
    realizedProfitLossToman: input.transactionValueToman - costBasisRemovedToman,
  }
}

export interface PortfolioPerformance {
  currentValueToman: number
  costBasisToman: number
  unrealizedProfitLossToman: number
  realizedProfitLossToman: number
  totalProfitLossToman: number
  estimatedAssetCount: number
  untrackedSaleCount: number
}

export function getAssetCurrentValue(asset: UserAsset, rates: MarketRate[]): number {
  if (asset.category === 'market' && asset.marketAssetId) {
    const currentRate = rates.find((rate) => rate.id === asset.marketAssetId)
    if (currentRate?.displayUnit === 'تومان' && Number.isFinite(currentRate.price) && currentRate.price > 0) {
      return asset.amount * currentRate.price
    }
  }
  return asset.totalValueToman
}

export function getAssetCostBasis(asset: UserAsset): number {
  return typeof asset.costBasisToman === 'number' && Number.isFinite(asset.costBasisToman)
    ? Math.max(0, asset.costBasisToman)
    : Math.max(0, asset.totalValueToman)
}

export function calculateAssetUnrealizedProfitLoss(asset: UserAsset, rates: MarketRate[]): number {
  return getAssetCurrentValue(asset, rates) - getAssetCostBasis(asset)
}

export function calculatePortfolioPerformance(
  assets: UserAsset[],
  transactions: AssetTransaction[],
  rates: MarketRate[],
): PortfolioPerformance {
  const currentValueToman = assets.reduce((sum, asset) => sum + getAssetCurrentValue(asset, rates), 0)
  const costBasisToman = assets.reduce((sum, asset) => sum + getAssetCostBasis(asset), 0)
  const unrealizedProfitLossToman = currentValueToman - costBasisToman
  const realizedProfitLossToman = transactions.reduce((sum, transaction) => {
    if (transaction.type !== 'sell') return sum
    return sum + (typeof transaction.realizedProfitLossToman === 'number' ? transaction.realizedProfitLossToman : 0)
  }, 0)

  return {
    currentValueToman,
    costBasisToman,
    unrealizedProfitLossToman,
    realizedProfitLossToman,
    totalProfitLossToman: unrealizedProfitLossToman + realizedProfitLossToman,
    estimatedAssetCount: assets.filter((asset) => asset.costBasisEstimated ?? true).length,
    untrackedSaleCount: transactions.filter((transaction) => transaction.type === 'sell' && typeof transaction.realizedProfitLossToman !== 'number').length,
  }
}

export function formatSignedToman(value: number): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return `${sign}${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }).format(Math.abs(Math.round(value)))} تومان`
}

export function formatSignedPercent(value: number): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return `${sign}${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(Math.abs(value))}٪`
}

export function getProfitLossTone(value: number): 'positive' | 'negative' | 'neutral' {
  return value > 0 ? 'positive' : value < 0 ? 'negative' : 'neutral'
}
