import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { monthKeyFromGregorian } from './jalali'
import type { Expense, ExpenseShare, ExpenseShareInput, MonthStats, Person, Shop } from './types'

type Env = {
  DATA: KVNamespace
  CORS_ORIGINS?: string
}

type Item = { id: number; name: string }
type ExpenseRow = { id: number; person_id: number; shop_id: number; item_id: number; date: string; amount: number }
type ShareRow = { expense_id: number; person_id: number; share: number }

type State = {
  persons: Person[]
  shops: Shop[]
  items: Item[]
  expenses: ExpenseRow[]
  expense_shares: ShareRow[]
  nextShopId: number
  nextItemId: number
  nextExpenseId: number
}

const STATE_KEY = 'state'
const app = new Hono<{ Bindings: Env }>()

app.use('*', async (c, next) => {
  const origins = (c.env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const handler = cors({
    origin: (origin) => {
      if (!origin) return origins[0] || '*'
      if (origins.includes(origin)) return origin
      if (origin.includes('exar.armindashti.workers.dev')) return origin
      if (origins.includes('*')) return origin
      return origins[0] || ''
    },
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Authorization', 'Content-Type'],
  })
  return handler(c, next)
})

function jsonError(error: string, status: number) {
  return Response.json({ error }, { status })
}

function validateShares(shares: ExpenseShareInput[]): string | null {
  const seen = new Set<number>()
  let sum = 0
  for (const s of shares) {
    if (s.person_id !== 1 && s.person_id !== 2) return 'share person_id must be 1 or 2'
    if (s.share < 0) return 'share must be >= 0'
    if (seen.has(s.person_id)) return 'duplicate person in shares'
    seen.add(s.person_id)
    sum += s.share
  }
  for (const id of [1, 2]) {
    if (!seen.has(id)) return 'shares must include every person'
  }
  if (Math.abs(sum - 1) > 0.001) return 'shares must sum to 1'
  return null
}

function validateWholeAmount(amount: number): string | null {
  if (!Number.isFinite(amount)) return 'amount must be a number'
  if (amount < 0) return 'amount must be >= 0'
  if (amount !== Math.trunc(amount)) return 'amount must be a whole number'
  return null
}

function emptyState(): State {
  return {
    persons: [
      { id: 1, name: 'armin' },
      { id: 2, name: 'ramin' },
    ],
    shops: [],
    items: [],
    expenses: [],
    expense_shares: [],
    nextShopId: 1,
    nextItemId: 1,
    nextExpenseId: 1,
  }
}

let writeQueue: Promise<unknown> = Promise.resolve()

async function loadState(env: Env): Promise<State> {
  const raw = await env.DATA.get(STATE_KEY)
  if (!raw) return emptyState()
  const s = JSON.parse(raw) as State
  if (!Array.isArray(s.persons)) s.persons = emptyState().persons
  if (!Array.isArray(s.shops)) s.shops = []
  if (!Array.isArray(s.items)) s.items = []
  if (!Array.isArray(s.expenses)) s.expenses = []
  if (!Array.isArray(s.expense_shares)) s.expense_shares = []
  s.nextShopId = s.nextShopId || Math.max(0, ...s.shops.map((x) => x.id)) + 1
  s.nextItemId = s.nextItemId || Math.max(0, ...s.items.map((x) => x.id)) + 1
  s.nextExpenseId = s.nextExpenseId || Math.max(0, ...s.expenses.map((x) => x.id)) + 1
  return s
}

function mutateState<T>(env: Env, fn: (state: State) => T | Promise<T>): Promise<T> {
  const run = writeQueue.then(async () => {
    const state = await loadState(env)
    const result = await fn(state)
    await env.DATA.put(STATE_KEY, JSON.stringify(state))
    return result
  })
  writeQueue = run.catch(() => undefined)
  return run
}

function sharesFor(state: State, expenseId: number): ExpenseShare[] {
  return state.expense_shares
    .filter((x) => x.expense_id === expenseId)
    .sort((a, b) => a.person_id - b.person_id)
    .map((x) => ({
      person_id: x.person_id,
      person_name: state.persons.find((p) => p.id === x.person_id)?.name,
      share: x.share,
    }))
}

function fetchExpense(state: State, id: number): Expense | null {
  const row = state.expenses.find((e) => e.id === id)
  if (!row) return null
  return {
    id: row.id,
    person_id: row.person_id,
    person_name: state.persons.find((p) => p.id === row.person_id)?.name,
    shop_id: row.shop_id,
    shop_name: state.shops.find((s) => s.id === row.shop_id)?.name,
    item_id: row.item_id,
    name: state.items.find((i) => i.id === row.item_id)?.name ?? '',
    date: row.date,
    amount: row.amount,
    shares: sharesFor(state, id),
  }
}

function upsertItem(state: State, name: string): number {
  const existing = state.items.find((i) => i.name.toLowerCase() === name.toLowerCase())
  if (existing) return existing.id
  const item = { id: state.nextItemId++, name }
  state.items.push(item)
  return item.id
}

function insertShares(state: State, expenseId: number, shares: ExpenseShareInput[]) {
  for (const s of shares) {
    state.expense_shares.push({ expense_id: expenseId, person_id: s.person_id, share: s.share })
  }
}

app.get('/api/health', (c) => c.json({ status: 'ok' }))

app.get('/api/persons', async (c) => {
  const state = await loadState(c.env)
  return c.json([...state.persons].sort((a, b) => a.id - b.id))
})

app.get('/api/shops', async (c) => {
  const q = (c.req.query('q') || '').trim()
  if (q && [...q].length < 3) return c.json([])
  const state = await loadState(c.env)
  let list = [...state.shops]
  if (q) list = list.filter((s) => s.name.toLowerCase().includes(q.toLowerCase()))
  list.sort((a, b) => a.name.localeCompare(b.name))
  return c.json(list)
})

app.post('/api/shops', async (c) => {
  const body = await c.req.json<{ name?: string }>()
  const name = (body.name || '').trim()
  if (!name) return jsonError('name is required', 400)
  const res = await mutateState(c.env, (s) => {
    if (s.shops.some((x) => x.name === name)) return { conflict: true as const }
    const shop = { id: s.nextShopId++, name }
    s.shops.push(shop)
    return { shop }
  })
  if ('conflict' in res) return jsonError('shop already exists', 409)
  return c.json(res.shop, 201)
})

app.put('/api/shops/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return jsonError('invalid shop id', 400)
  const body = await c.req.json<{ name?: string }>()
  const name = (body.name || '').trim()
  if (!name) return jsonError('name is required', 400)
  const res = await mutateState(c.env, (s) => {
    if (s.shops.some((x) => x.id !== id && x.name === name)) return { conflict: true as const }
    const shop = s.shops.find((x) => x.id === id)
    if (!shop) return { missing: true as const }
    shop.name = name
    return { shop }
  })
  if ('conflict' in res) return jsonError('shop already exists', 409)
  if ('missing' in res) return jsonError('shop not found', 404)
  return c.json({ id, name })
})

app.delete('/api/shops/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return jsonError('invalid shop id', 400)
  const res = await mutateState(c.env, (s) => {
    if (s.expenses.some((e) => e.shop_id === id)) return { inUse: true as const }
    const before = s.shops.length
    s.shops = s.shops.filter((x) => x.id !== id)
    return { deleted: s.shops.length !== before }
  })
  if ('inUse' in res) return jsonError('shop is used by expenses', 409)
  if (!res.deleted) return jsonError('shop not found', 404)
  return c.body(null, 204)
})

app.get('/api/items', async (c) => {
  const q = (c.req.query('q') || '').trim()
  if (q && [...q].length < 3) return c.json([])
  const state = await loadState(c.env)
  let list = [...state.items]
  if (q) list = list.filter((i) => i.name.toLowerCase().includes(q.toLowerCase()))
  list.sort((a, b) => a.name.localeCompare(b.name))
  return c.json(list)
})

app.post('/api/items', async (c) => {
  const body = await c.req.json<{ name?: string }>()
  const name = (body.name || '').trim()
  if (!name) return jsonError('name is required', 400)
  const res = await mutateState(c.env, (s) => {
    if (s.items.some((x) => x.name === name)) return { conflict: true as const }
    const item = { id: s.nextItemId++, name }
    s.items.push(item)
    return { item }
  })
  if ('conflict' in res) return jsonError('item already exists', 409)
  return c.json(res.item, 201)
})

app.put('/api/items/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return jsonError('invalid item id', 400)
  const body = await c.req.json<{ name?: string }>()
  const name = (body.name || '').trim()
  if (!name) return jsonError('name is required', 400)
  const res = await mutateState(c.env, (s) => {
    if (s.items.some((x) => x.id !== id && x.name === name)) return { conflict: true as const }
    const item = s.items.find((x) => x.id === id)
    if (!item) return { missing: true as const }
    item.name = name
    return { item }
  })
  if ('conflict' in res) return jsonError('item already exists', 409)
  if ('missing' in res) return jsonError('item not found', 404)
  return c.json({ id, name })
})

app.delete('/api/items/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return jsonError('invalid item id', 400)
  const res = await mutateState(c.env, (s) => {
    if (s.expenses.some((e) => e.item_id === id)) return { inUse: true as const }
    const before = s.items.length
    s.items = s.items.filter((x) => x.id !== id)
    return { deleted: s.items.length !== before }
  })
  if ('inUse' in res) return jsonError('item is used by expenses', 409)
  if (!res.deleted) return jsonError('item not found', 404)
  return c.body(null, 204)
})

app.get('/api/stats', async (c) => {
  const fromDate = c.req.query('from_date') || ''
  const toDate = c.req.query('to_date') || ''
  const state = await loadState(c.env)
  const byMonth = new Map<string, MonthStats>()
  for (const row of state.expenses) {
    if (fromDate && row.date < fromDate) continue
    if (toDate && row.date > toDate) continue
    const month = monthKeyFromGregorian(row.date)
    if (!month) continue
    let stats = byMonth.get(month)
    if (!stats) {
      stats = { month, armin: 0, ramin: 0, total: 0, armin_share: 0, ramin_share: 0 }
      byMonth.set(month, stats)
    }
    const arminShare = state.expense_shares.find((x) => x.expense_id === row.id && x.person_id === 1)?.share ?? 0
    const raminShare = state.expense_shares.find((x) => x.expense_id === row.id && x.person_id === 2)?.share ?? 0
    stats.total += row.amount
    if (row.person_id === 1) stats.armin += row.amount
    else if (row.person_id === 2) stats.ramin += row.amount
    stats.armin_share += row.amount * arminShare
    stats.ramin_share += row.amount * raminShare
  }
  const months = [...byMonth.values()].sort((a, b) => (a.month < b.month ? 1 : -1))
  return c.json({ by_month: months })
})

app.get('/api/expenses/check-duplicate', async (c) => {
  const date = (c.req.query('date') || '').trim()
  if (!date) return jsonError('date is required', 400)
  const excludeID = (c.req.query('exclude_id') || '').trim()
  const itemIDStr = (c.req.query('item_id') || '').trim()
  const name = (c.req.query('name') || '').trim()
  const state = await loadState(c.env)
  let count = 0
  if (itemIDStr) {
    const itemID = Number(itemIDStr)
    if (!Number.isFinite(itemID)) return jsonError('invalid item_id', 400)
    count = state.expenses.filter((e) => e.item_id === itemID && e.date === date && (!excludeID || e.id !== Number(excludeID))).length
  } else if (name) {
    const itemIDs = new Set(state.items.filter((i) => i.name.toLowerCase() === name.toLowerCase()).map((i) => i.id))
    count = state.expenses.filter((e) => itemIDs.has(e.item_id) && e.date === date && (!excludeID || e.id !== Number(excludeID))).length
  } else {
    return jsonError('item_id or name is required', 400)
  }
  return c.json({ exists: count > 0, count })
})

app.get('/api/expenses', async (c) => {
  const personID = c.req.query('person_id')
  const from = c.req.query('from_date')
  const to = c.req.query('to_date')
  const state = await loadState(c.env)
  const expenses = state.expenses
    .filter((e) => {
      if (personID && String(e.person_id) !== String(personID)) return false
      if (from && e.date < from) return false
      if (to && e.date > to) return false
      return true
    })
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id))
    .map((row) => fetchExpense(state, row.id))
    .filter(Boolean) as Expense[]
  return c.json(expenses)
})

app.get('/api/expenses/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return jsonError('invalid expense id', 400)
  const state = await loadState(c.env)
  const expense = fetchExpense(state, id)
  if (!expense) return jsonError('expense not found', 404)
  return c.json(expense)
})

app.post('/api/expenses', async (c) => {
  const body = await c.req.json<{
    person_id?: number
    shop_id?: number
    date?: string
    items?: { name?: string; amount?: number; shares?: ExpenseShareInput[] }[]
  }>()
  const personId = Number(body.person_id)
  const shopId = Number(body.shop_id)
  const date = (body.date || '').trim()
  const items = body.items || []
  if (personId !== 1 && personId !== 2) return jsonError('person_id must be 1 or 2', 400)
  if (!date) return jsonError('date is required', 400)
  if (!items.length) return jsonError('items is required', 400)
  for (const item of items) {
    const shareErr = validateShares(item.shares || [])
    if (shareErr) return jsonError(shareErr, 400)
    if (!(item.name || '').trim()) return jsonError('item name is required', 400)
    const amountErr = validateWholeAmount(Number(item.amount))
    if (amountErr) return jsonError(amountErr, 400)
  }
  const res = await mutateState(c.env, (s) => {
    if (!s.shops.some((x) => x.id === shopId)) return { badShop: true as const }
    const createdIDs: number[] = []
    for (const item of items) {
      const name = (item.name || '').trim()
      const itemId = upsertItem(s, name)
      const expenseId = s.nextExpenseId++
      s.expenses.push({ id: expenseId, person_id: personId, shop_id: shopId, item_id: itemId, date, amount: Number(item.amount) })
      insertShares(s, expenseId, item.shares || [])
      createdIDs.push(expenseId)
    }
    return { created: createdIDs.map((id) => fetchExpense(s, id)).filter(Boolean) as Expense[] }
  })
  if ('badShop' in res) return jsonError('invalid shop_id', 400)
  return c.json(res.created, 201)
})

app.put('/api/expenses/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return jsonError('invalid expense id', 400)
  const body = await c.req.json<{
    person_id?: number
    shop_id?: number
    date?: string
    name?: string
    amount?: number
    shares?: ExpenseShareInput[]
  }>()
  const personId = Number(body.person_id)
  const shopId = Number(body.shop_id)
  const date = (body.date || '').trim()
  const name = (body.name || '').trim()
  const amount = Number(body.amount)
  const shares = body.shares || []
  if (personId !== 1 && personId !== 2) return jsonError('person_id must be 1 or 2', 400)
  const shareErr = validateShares(shares)
  if (shareErr) return jsonError(shareErr, 400)
  const amountErr = validateWholeAmount(amount)
  if (amountErr) return jsonError(amountErr, 400)
  if (!name) return jsonError('name is required', 400)
  const res = await mutateState(c.env, (s) => {
    if (!s.shops.some((x) => x.id === shopId)) return { badShop: true as const }
    const row = s.expenses.find((e) => e.id === id)
    if (!row) return { missing: true as const }
    const itemId = upsertItem(s, name)
    row.person_id = personId
    row.shop_id = shopId
    row.item_id = itemId
    row.date = date
    row.amount = amount
    s.expense_shares = s.expense_shares.filter((x) => x.expense_id !== id)
    insertShares(s, id, shares)
    return { expense: fetchExpense(s, id) }
  })
  if ('badShop' in res) return jsonError('invalid shop_id', 400)
  if ('missing' in res) return jsonError('expense not found', 404)
  return c.json(res.expense || { id })
})

app.delete('/api/expenses/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return jsonError('invalid expense id', 400)
  const deleted = await mutateState(c.env, (s) => {
    const before = s.expenses.length
    s.expenses = s.expenses.filter((e) => e.id !== id)
    if (s.expenses.length === before) return false
    s.expense_shares = s.expense_shares.filter((x) => x.expense_id !== id)
    return true
  })
  if (!deleted) return jsonError('expense not found', 404)
  return c.body(null, 204)
})

app.notFound((c) => jsonError('not found', 404))

export default app
