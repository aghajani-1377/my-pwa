export type CashFlowTransactionType = 'income' | 'expense'

export interface CashFlowTransaction {
  id: string
  type: CashFlowTransactionType
  category: string
  amountToman: number
  date: string
  description: string
  createdAt: string
}

export interface CashFlowTransactionInput {
  type: CashFlowTransactionType
  category: string
  amountToman: number
  date: string
  description: string
}
