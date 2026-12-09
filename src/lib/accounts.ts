export type AccountType = 'checking' | 'savings' | 'credit_card' | 'cash' | 'other'

export interface Account {
  id: string
  name: string
  type: AccountType
}

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: 'Conta corrente',
  savings: 'Poupança',
  credit_card: 'Cartão de crédito',
  cash: 'Dinheiro',
  other: 'Outra',
}

export function toAccountType(value: string): AccountType {
  return value in ACCOUNT_TYPE_LABELS ? (value as AccountType) : 'other'
}
