import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import * as XLSX from 'xlsx'
import { buildSnapshots, currentLoans, makeAllocations, monthlyInterest, rate, won } from './finance'
import { loadPlanner, savePlanner } from './storage'
import type { Loan, PaymentEvent, RepaymentMode } from './types'

const uid = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`

const starterLoans: Loan[] = [
  { id: 'mother', bank: '새마을금고', item: '장모님', balance: 246270200, annualRate: 3.99, monthlyPayment: 720000, priority: 4, note: '가족 대출' },
  { id: 'lg-100', bank: '새마을금고', item: 'LG 대출', balance: 100000000, annualRate: 3.69, monthlyPayment: 0, priority: 5 },
  { id: 'lg-50', bank: '새마을금고', item: 'LG 대출', balance: 50000000, annualRate: 3.69, monthlyPayment: 0, priority: 6 },
  { id: 'other', bank: '새마을금고', item: '기타', balance: 20000000, annualRate: 4.06, monthlyPayment: 0, priority: 3 },
  { id: 'matong', bank: '새마을금고', item: '마통', balance: 37951166, annualRate: 3.96, monthlyPayment: 0, priority: 4, note: '마이너스통장' },
  { id: 'fire', bank: '삼성화재', item: '학원', balance: 18000000, annualRate: 4.19, monthlyPayment: 0, priority: 2 },
  { id: 'life', bank: '삼성생명', item: '학원', balance: 13280000, annualRate: 5.5, monthlyPayment: 0, priority: 1 },
]

const starterEvents: PaymentEvent[] = [
  { id: 'event-1', date: '2026-08-31', amount: 25280000, mode: 'priority', memo: '기존 상환 기록', allocations: [{ loanId: 'life', amount: 13280000 }, { loanId: 'fire', amount: 12000000 }] },
  { id: 'event-2', date: '2026-10-14', amount: 111280000, mode: 'priority', memo: '기존 상환 기록', allocations: [{ loanId: 'fire', amount: 6000000 }, { loanId: 'other', amount: 20000000 }, { loanId: 'matong', amount: 37951166 }, { loanId: 'mother', amount: 47328834 }] },
]

const emptyLoan = (): Loan => ({ id: uid(), bank: '', item: '', balance: 0, annualRate: 0, monthlyPayment: 0, priority: 1, maturityDate: '', prepaymentFeeRate: 0, note: '' })

function numberValue(value: unknown) {
  if (typeof value === 'number') return value
  return Number(String(value ?? '').replace(/[원,%\s,]/g, '')) || 0
}

function readField(row: Record<string, unknown>, names: string[]) {
  const key = Object.keys(row).find((candidate) => names.some((name) => candidate.replace(/\s/g, '').includes(name)))
  return key ? row[key] : undefined
}

export default function App() {
  const [loans, setLoans] = useState<Loan[]>(starterLoans)
  const [events, setEvents] = useState<PaymentEvent[]>(starterEvents)
  const [loaded, setLoaded] = useState(false)
  const [activeTab, setActiveTab] = useState<'plan' | 'loans'>('plan')
  const [expanded, setExpanded] = useState<string | null>(starterEvents[1].id)
  const [notice, setNotice] = useState('')
  const [loanDraft, setLoanDraft] = useState<Loan>(emptyLoan())
  const [editingId, setEditingId] = useState<string | null>(null)
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10))
  const [paymentAmount, setPaymentAmount] = useState('')
  const [mode, setMode] = useState<RepaymentMode>('priority')
  const uploadRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    loadPlanner().then((data) => {
      if (data?.loans?.length) {
        setLoans(data.loans)
        setEvents(data.events ?? [])
      }
    }).catch(() => setNotice('브라우저 저장소를 열 수 없어 이번 세션에만 저장됩니다.')).finally(() => setLoaded(true))
  }, [])

  useEffect(() => {
    if (loaded) savePlanner({ loans, events }).catch(() => undefined)
  }, [loans, events, loaded])

  const snapshots = useMemo(() => buildSnapshots(loans, events), [loans, events])
  const latest = snapshots.at(-1)
  const displayedLoans = latest?.loans ?? loans.map((loan) => ({ ...loan, beforeBalance: loan.balance, repaid: 0, remainingBalance: loan.balance, monthlyInterest: monthlyInterest(loan.balance, loan.annualRate) }))
  const totals = useMemo(() => ({
    balance: displayedLoans.reduce((sum, loan) => sum + loan.remainingBalance, 0),
    interest: displayedLoans.reduce((sum, loan) => sum + loan.monthlyInterest, 0),
  }), [displayedLoans])
  const nextLoan = displayedLoans.filter((loan) => loan.remainingBalance > 0).sort((a, b) => a.priority - b.priority || b.annualRate - a.annualRate)[0]
  const preview = useMemo(() => makeAllocations(currentLoans(loans, events), numberValue(paymentAmount), mode), [loans, events, paymentAmount, mode])
  const previewTotal = preview.reduce((sum, allocation) => sum + allocation.amount, 0)

  const addPayment = (event: FormEvent) => {
    event.preventDefault()
    const amount = numberValue(paymentAmount)
    if (!paymentDate || amount <= 0) return setNotice('입금일과 0원보다 큰 입금액을 입력해 주세요.')
    if (!preview.length) return setNotice('상환 가능한 대출 잔액이 없습니다.')
    const payment: PaymentEvent = { id: uid(), date: paymentDate, amount, mode, allocations: preview, memo: mode === 'priority' ? '우선순위 자동 배분' : '고금리 우선 자동 배분' }
    setEvents((previous) => [...previous, payment])
    setPaymentAmount('')
    setExpanded(payment.id)
    setNotice(`${won(previewTotal)}을 ${mode === 'priority' ? '상환 우선순위' : '고금리'} 기준으로 배분했습니다.`)
  }

  const saveLoan = (event: FormEvent) => {
    event.preventDefault()
    if (!loanDraft.bank.trim() || !loanDraft.item.trim() || loanDraft.balance < 0 || loanDraft.annualRate < 0) return setNotice('은행, 항목, 잔액, 이자율을 확인해 주세요.')
    if (editingId) setLoans((previous) => previous.map((loan) => loan.id === editingId ? loanDraft : loan))
    else setLoans((previous) => [...previous, loanDraft])
    setLoanDraft(emptyLoan())
    setEditingId(null)
    setNotice(editingId ? '대출 항목을 수정했습니다.' : '대출 항목을 추가했습니다.')
  }

  const editLoan = (loan: Loan) => {
    setLoanDraft(loan)
    setEditingId(loan.id)
    setActiveTab('loans')
  }

  const removeLoan = (id: string) => {
    if (!confirm('이 대출 항목을 삭제할까요? 관련 과거 상환 기록도 함께 정리됩니다.')) return
    setLoans((previous) => previous.filter((loan) => loan.id !== id))
    setEvents((previous) => previous.map((item) => ({ ...item, allocations: item.allocations.filter((allocation) => allocation.loanId !== id) })))
    setNotice('대출 항목을 삭제했습니다.')
  }

  const removePayment = (id: string) => {
    const target = events.find((item) => item.id === id)
    if (!target || !confirm('Delete this repayment record? Later repayment totals will be recalculated.')) return
    setEvents((previous) => previous.filter((item) => item.id !== id))
    setExpanded(null)
    setNotice('Repayment record deleted.')
  }

  const onUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      const buffer = await file.arrayBuffer()
      const workbook = XLSX.read(buffer, { type: 'array' })
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[workbook.SheetNames[0]], { defval: '' })
      const imported = rows.map((row, index): Loan | null => {
        const bank = String(readField(row, ['은행', '금융기관']) ?? '').trim()
        const item = String(readField(row, ['항목', '대출명', '상품']) ?? '').trim()
        const balance = numberValue(readField(row, ['대출금액', '대출잔액', '잔액']))
        if (!bank || !item || !balance) return null
        return {
          id: uid(), bank, item, balance,
          annualRate: numberValue(readField(row, ['이자율', '금리'])),
          monthlyPayment: numberValue(readField(row, ['월상환액', '월납입액'])),
          priority: numberValue(readField(row, ['상환순위', '우선순위'])) || index + 1,
          maturityDate: String(readField(row, ['만기일']) ?? ''),
          prepaymentFeeRate: numberValue(readField(row, ['중도상환수수료'])),
          note: String(readField(row, ['메모', '비고']) ?? ''),
        }
      }).filter((loan): loan is Loan => loan !== null)
      if (!imported.length) throw new Error('인식 가능한 행이 없습니다.')
      if (!confirm(`${imported.length}개 대출을 불러옵니다. 현재 대출 및 상환 기록은 새 데이터로 교체됩니다.`)) return
      setLoans(imported)
      setEvents([])
      setActiveTab('loans')
      setNotice(`${imported.length}개 대출 항목을 불러왔습니다. 금리와 우선순위를 확인해 주세요.`)
    } catch {
      setNotice('파일을 읽지 못했습니다. DRM이 해제된 xlsx 또는 csv인지, 헤더에 은행·항목·대출금액 등이 있는지 확인해 주세요.')
    } finally {
      event.target.value = ''
    }
  }

  const exportCsv = () => {
    const rows = snapshots.flatMap((snapshot) => snapshot.loans.map((loan) => ({
      기준일: snapshot.event.date, 입금액: snapshot.event.amount, 은행: loan.bank, 항목: loan.item, 이자율: loan.annualRate,
      상환전잔액: loan.beforeBalance, 상환액: loan.repaid, 상환후잔액: loan.remainingBalance, 월예상이자: loan.monthlyInterest, 상태: loan.remainingBalance === 0 ? '완납' : '진행중',
    })))
    const sheet = XLSX.utils.json_to_sheet(rows)
    const csv = XLSX.utils.sheet_to_csv(sheet)
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = '대출상환누적표.csv'
    link.click()
    URL.revokeObjectURL(link.href)
  }

  return <main className="app-shell">
    <header className="topbar">
      <div><p className="eyebrow">CALM FINANCE</p><h1>대출 상환 플래너</h1></div>
      <div className="top-actions">
        <input ref={uploadRef} className="sr-only" type="file" accept=".xlsx,.xls,.csv" onChange={onUpload} />
        <button className="button secondary" onClick={() => uploadRef.current?.click()}>Excel / CSV 업로드</button>
        <button className="button primary" onClick={() => document.getElementById('payment-form')?.scrollIntoView({ behavior: 'smooth' })}>입금 추가</button>
      </div>
    </header>

    {notice && <div className="notice"><span>{notice}</span><button onClick={() => setNotice('')} aria-label="알림 닫기">×</button></div>}

    <section className="metric-grid" aria-label="대출 요약">
      <Metric label="총 대출 잔액" value={won(totals.balance)} helper={`${displayedLoans.filter((loan) => loan.remainingBalance > 0).length}개 대출 진행 중`} />
      <Metric label="월 예상 이자" value={won(totals.interest)} helper="잔액 × 연이자율 ÷ 12 기준" />
      <Metric label="다음 우선 상환" value={nextLoan ? nextLoan.item : '모든 대출 완납'} helper={nextLoan ? `${nextLoan.bank} · ${rate(nextLoan.annualRate)} · 우선순위 ${nextLoan.priority}` : '훌륭합니다'} emphasis />
    </section>

    <nav className="tabs" aria-label="주요 메뉴">
      <button className={activeTab === 'plan' ? 'active' : ''} onClick={() => setActiveTab('plan')}>상환 계획</button>
      <button className={activeTab === 'loans' ? 'active' : ''} onClick={() => setActiveTab('loans')}>대출 관리 <span>{loans.length}</span></button>
    </nav>

    {activeTab === 'plan' ? <>
      <section className="planner-card" id="payment-form">
        <div className="section-heading"><div><p className="eyebrow">NEW PAYMENT</p><h2>입금액으로 상환 계획 만들기</h2></div><p>입금액을 넣으면 현재 잔액 기준으로 자동 배분합니다.</p></div>
        <form className="payment-form" onSubmit={addPayment}>
          <label>입금일<input type="date" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} /></label>
          <label>입금 금액<input inputMode="numeric" placeholder="예: 25,000,000" value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value.replace(/[^0-9]/g, ''))} /></label>
          <label>상환 정책<select value={mode} onChange={(event) => setMode(event.target.value as RepaymentMode)}><option value="priority">상환 우선순위 기준</option><option value="rate">고금리 우선 기준</option></select></label>
          <button className="button primary" type="submit">상환표 생성</button>
        </form>
        {numberValue(paymentAmount) > 0 && <div className="allocation-preview"><strong>자동 배분 미리보기</strong><span>{preview.length ? preview.map((allocation) => { const loan = currentLoans(loans, events).find((item) => item.id === allocation.loanId); return `${loan?.item ?? '대출'} ${won(allocation.amount)}` }).join(' · ') : '상환할 잔액이 없습니다.'}</span>{numberValue(paymentAmount) > previewTotal && <em>미배정 금액 {won(numberValue(paymentAmount) - previewTotal)}</em>}</div>}
      </section>

      <section className="history-section">
        <div className="section-heading"><div><p className="eyebrow">REPAYMENT HISTORY</p><h2>누적 상환 현황</h2></div><button className="text-button" onClick={exportCsv} disabled={!snapshots.length}>CSV 내보내기</button></div>
        {!snapshots.length ? <div className="empty-state">입금 기록을 추가하면 날짜별 누적 상환표가 여기에 표시됩니다.</div> : snapshots.map((snapshot, index) => {
          const previousInterest = index === 0 ? loans.reduce((sum, loan) => sum + monthlyInterest(loan.balance, loan.annualRate), 0) : snapshots[index - 1].monthlyInterest
          const open = expanded === snapshot.event.id
          return <article className="snapshot-card" key={snapshot.event.id}>
            <div className="snapshot-header">
            <button className="snapshot-summary" onClick={() => setExpanded(open ? null : snapshot.event.id)} aria-expanded={open}>
              <div className="snapshot-date"><span>{snapshot.event.date}</span><small>{snapshot.event.memo || '상환 기록'}</small></div>
              <div><small>입금액</small><strong>{won(snapshot.event.amount)}</strong></div>
              <div><small>상환 후 잔액</small><strong>{won(snapshot.totalBalance)}</strong></div>
              <div><small>월 이자액</small><strong>{won(snapshot.monthlyInterest)}</strong></div>
              <div><small>월 이자 절감</small><strong className="positive">{won(Math.max(0, previousInterest - snapshot.monthlyInterest))}</strong></div>
              <span className="chevron">{open ? '−' : '+'}</span>
            </button>
            <button className="delete-payment" onClick={() => removePayment(snapshot.event.id)}>기록 삭제</button>
            </div>
            {open && <div className="table-wrap"><table><thead><tr><th>은행</th><th>항목</th><th>금리</th><th>상환 전 잔액</th><th>상환액</th><th>상환 후 잔액</th><th>월 예상 이자</th><th>상태</th></tr></thead><tbody>{snapshot.loans.map((loan) => <tr key={loan.id} className={loan.remainingBalance === 0 ? 'completed-row' : ''}><td>{loan.bank}</td><td><strong>{loan.item}</strong></td><td>{rate(loan.annualRate)}</td><td>{won(loan.beforeBalance)}</td><td className="positive">{loan.repaid ? `− ${won(loan.repaid)}` : '—'}</td><td>{won(loan.remainingBalance)}</td><td>{won(loan.monthlyInterest)}</td><td><Status complete={loan.remainingBalance === 0} /></td></tr>)}</tbody><tfoot><tr><td colSpan={5}>합계</td><td>{won(snapshot.totalBalance)}</td><td>{won(snapshot.monthlyInterest)}</td><td /></tr></tfoot></table></div>}
          </article>
        })}
      </section>
    </> : <section className="loan-manager">
      <div className="section-heading"><div><p className="eyebrow">LOAN DATA</p><h2>대출 항목 관리</h2></div><p>업로드한 대출은 여기서 항목별로 보완할 수 있습니다.</p></div>
      <div className="manager-grid"><form className="loan-form" onSubmit={saveLoan}><h3>{editingId ? '대출 항목 수정' : '대출 항목 추가'}</h3><div className="form-grid">
        <Field label="은행" value={loanDraft.bank} onChange={(value) => setLoanDraft({ ...loanDraft, bank: value })} required />
        <Field label="항목" value={loanDraft.item} onChange={(value) => setLoanDraft({ ...loanDraft, item: value })} required />
        <NumberField label="대출 잔액" value={loanDraft.balance} onChange={(value) => setLoanDraft({ ...loanDraft, balance: value })} />
        <NumberField label="연 이자율 (%)" value={loanDraft.annualRate} step="0.01" onChange={(value) => setLoanDraft({ ...loanDraft, annualRate: value })} />
        <NumberField label="월 상환액" value={loanDraft.monthlyPayment} onChange={(value) => setLoanDraft({ ...loanDraft, monthlyPayment: value })} />
        <NumberField label="상환 우선순위" value={loanDraft.priority} onChange={(value) => setLoanDraft({ ...loanDraft, priority: value })} />
        <label>만기일<input type="date" value={loanDraft.maturityDate ?? ''} onChange={(event) => setLoanDraft({ ...loanDraft, maturityDate: event.target.value })} /></label>
        <NumberField label="중도상환수수료 (%)" value={loanDraft.prepaymentFeeRate ?? 0} step="0.01" onChange={(value) => setLoanDraft({ ...loanDraft, prepaymentFeeRate: value })} />
        <label className="full">메모<textarea value={loanDraft.note ?? ''} onChange={(event) => setLoanDraft({ ...loanDraft, note: event.target.value })} placeholder="대출 조건, 상환 관련 메모를 입력하세요." /></label>
      </div><div className="form-actions">{editingId && <button className="button secondary" type="button" onClick={() => { setLoanDraft(emptyLoan()); setEditingId(null) }}>취소</button>}<button className="button primary" type="submit">{editingId ? '수정 저장' : '대출 추가'}</button></div></form>
      <div className="loan-list">{loans.map((loan) => <article key={loan.id} className="loan-row"><div><span className="bank-name">{loan.bank}</span><h3>{loan.item}</h3><small>{rate(loan.annualRate)} · 우선순위 {loan.priority}{loan.note ? ` · ${loan.note}` : ''}</small></div><div className="loan-row-amount"><strong>{won(loan.balance)}</strong><small>월 이자 {won(monthlyInterest(loan.balance, loan.annualRate))}</small></div><div className="row-actions"><button onClick={() => editLoan(loan)}>수정</button><button className="danger" onClick={() => removeLoan(loan.id)}>삭제</button></div></article>)}</div></div>
    </section>}
  </main>
}

function Metric({ label, value, helper, emphasis = false }: { label: string; value: string; helper: string; emphasis?: boolean }) {
  return <article className={`metric-card ${emphasis ? 'emphasis' : ''}`}><span>{label}</span><strong>{value}</strong><small>{helper}</small></article>
}

function Status({ complete }: { complete: boolean }) { return <span className={`status ${complete ? 'complete' : 'progress'}`}>{complete ? '완납' : '진행중'}</span> }

function Field({ label, value, onChange, required = false }: { label: string; value: string; onChange: (value: string) => void; required?: boolean }) {
  return <label>{label}<input required={required} value={value} onChange={(event) => onChange(event.target.value)} /></label>
}

function NumberField({ label, value, onChange, step = '1' }: { label: string; value: number; onChange: (value: number) => void; step?: string }) {
  return <label>{label}<input type="number" min="0" step={step} value={value || ''} onChange={(event) => onChange(Number(event.target.value))} /></label>
}
