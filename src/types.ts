export type RepaymentMode = 'priority' | 'rate'

export type Loan = {
  id: string
  bank: string
  item: string
  balance: number
  annualRate: number
  monthlyPayment: number
  priority: number
  maturityDate?: string
  prepaymentFeeRate?: number
  note?: string
}

export type Allocation = { loanId: string; amount: number }

export type PaymentEvent = {
  id: string
  date: string
  amount: number
  mode: RepaymentMode
  allocations: Allocation[]
  memo?: string
}

export type LoanResult = Loan & {
  beforeBalance: number
  repaid: number
  remainingBalance: number
  monthlyInterest: number
}

export type Snapshot = {
  event: PaymentEvent
  loans: LoanResult[]
  totalBalance: number
  monthlyInterest: number
}
