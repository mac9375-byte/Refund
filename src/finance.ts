import type { Allocation, Loan, PaymentEvent, RepaymentMode, Snapshot } from './types'

export const won = (value: number) => `${Math.round(value).toLocaleString('ko-KR')}원`
export const rate = (value: number) => `${value.toFixed(2)}%`
export const monthlyInterest = (balance: number, annualRate: number) => Math.round((balance * annualRate) / 1200)

export function sortForRepayment(loans: Loan[], mode: RepaymentMode) {
  return [...loans].sort((a, b) => {
    if (mode === 'rate') return b.annualRate - a.annualRate || a.priority - b.priority
    return a.priority - b.priority || b.annualRate - a.annualRate
  })
}

export function makeAllocations(loans: Loan[], amount: number, mode: RepaymentMode): Allocation[] {
  let remaining = amount
  return sortForRepayment(loans.filter((loan) => loan.balance > 0), mode)
    .map((loan) => {
      const repaid = Math.min(loan.balance, remaining)
      remaining -= repaid
      return { loanId: loan.id, amount: repaid }
    })
    .filter((allocation) => allocation.amount > 0)
}

export function buildSnapshots(baseLoans: Loan[], events: PaymentEvent[]): Snapshot[] {
  let current = baseLoans.map((loan) => ({ ...loan }))
  return [...events]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((event) => {
      const allocationMap = new Map(event.allocations.map((item) => [item.loanId, item.amount]))
      const loans = current.map((loan) => {
        const repaid = Math.min(loan.balance, allocationMap.get(loan.id) ?? 0)
        const remainingBalance = Math.max(0, loan.balance - repaid)
        return {
          ...loan,
          beforeBalance: loan.balance,
          repaid,
          remainingBalance,
          monthlyInterest: monthlyInterest(remainingBalance, loan.annualRate),
        }
      })
      current = loans.map(({ beforeBalance: _beforeBalance, repaid: _repaid, remainingBalance, monthlyInterest: _monthlyInterest, ...loan }) => ({
        ...loan,
        balance: remainingBalance,
      }))
      return {
        event,
        loans,
        totalBalance: loans.reduce((sum, loan) => sum + loan.remainingBalance, 0),
        monthlyInterest: loans.reduce((sum, loan) => sum + loan.monthlyInterest, 0),
      }
    })
}

export function currentLoans(baseLoans: Loan[], events: PaymentEvent[]) {
  const latest = buildSnapshots(baseLoans, events).at(-1)
  if (!latest) return baseLoans
  return latest.loans.map(({ beforeBalance: _beforeBalance, repaid: _repaid, remainingBalance, monthlyInterest: _monthlyInterest, ...loan }) => ({
    ...loan,
    balance: remainingBalance,
  }))
}
