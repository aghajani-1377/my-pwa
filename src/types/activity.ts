export type AssetActivityType = 'created' | 'updated' | 'deleted'

export interface AssetSnapshot {
  name: string
  amount: number
  unit: string
  totalValueToman: number
  costBasisToman?: number
  purchaseDate: string | null
}

export interface AssetActivity {
  id: string
  assetId: string
  assetName: string
  type: AssetActivityType
  before: AssetSnapshot | null
  after: AssetSnapshot | null
  changedFields: string[]
  createdAt: string
}
