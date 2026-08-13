import type { Loan, PaymentEvent } from './types'

const DB_NAME = 'loan-repayment-planner'
const STORE = 'planner'
const KEY = 'current'

export type StoredData = { loans: Loan[]; events: PaymentEvent[] }

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function loadPlanner(): Promise<StoredData | null> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(KEY)
    request.onsuccess = () => resolve(request.result ?? null)
    request.onerror = () => reject(request.error)
  })
}

export async function savePlanner(data: StoredData) {
  const db = await openDb()
  return new Promise<void>((resolve, reject) => {
    const request = db.transaction(STORE, 'readwrite').objectStore(STORE).put(data, KEY)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
  })
}
