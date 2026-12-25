import type { AssetId } from './market'

export type TransactionType = 'buy' | 'sell'

export interface AssetTransaction {
  id: string
  assetId: string
  assetName: string
  /** Market catalog id captured with new purchases; optional for older stored records. */
  marketAssetId?: AssetId | null
  type: TransactionType
  amount: number
  unit: string
  unitPriceToman: number
  totalValueToman: number
  transactionDate: string
  notes: string
  amountAfter: number
  totalValueAfterToman: number
  /** Realized P/L for a sale, calculated using weighted-average cost basis. */
  realizedProfitLossToman?: number
  /** Cost basis removed from the holding by this sale. */
  costBasisRemovedToman?: number
  createdAt: string
}

export interface AssetTransactionInput extends Omit<AssetTransaction, 'id' | 'amountAfter' | 'totalValueAfterToman' | 'realizedProfitLossToman' | 'costBasisRemovedToman' | 'createdAt'> {}
