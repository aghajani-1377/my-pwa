import type { AssetId } from './market'

export type AssetCategory = 'market' | 'cash' | 'stock' | 'other'

export interface UserAsset {
  id: string
  marketAssetId: AssetId | null
  category: AssetCategory
  name: string
  amount: number
  unit: string
  totalValueToman: number
  /** Remaining acquisition cost for the current holding (weighted-average method). */
  costBasisToman?: number
  /** True when the opening cost was inferred from the registered value rather than an actual purchase record. */
  costBasisEstimated?: boolean
  /** Indicates that buy/sell records have started updating the cost basis. */
  hasTrackedTransactions?: boolean
  /** Opening position snapshot, retained as later buy/sell trades change the live holding. */
  openingAmount?: number
  openingCostBasisToman?: number
  openingPurchaseDate?: string | null
  openingCostBasisEstimated?: boolean
  purchaseDate: string | null
  createdAt: string
  updatedAt: string
}

export interface UserAssetInput extends Omit<UserAsset, 'id' | 'createdAt' | 'updatedAt' | 'costBasisToman' | 'costBasisEstimated' | 'hasTrackedTransactions' | 'openingAmount' | 'openingCostBasisToman' | 'openingPurchaseDate' | 'openingCostBasisEstimated'> {
  costBasisToman?: number
  costBasisEstimated?: boolean
}
