import type { Member, Expense } from '../store/useStore'

export interface CurrencyBalance {
  currency: string
  balances: Record<string, number> // memberId -> balance
}

export interface Settlement {
  from: string // member name
  to: string // member name
  amount: number
  currency: string
}

/**
 * 计算 AA 分摊结果
 * 按币种分别计算
 */
export function calculateAA(expenses: Expense[], members: Member[]): Record<string, Settlement[]> {
  // 按币种分组
  const byCurrency = new Map<string, Expense[]>()
  for (const expense of expenses) {
    if (!byCurrency.has(expense.currency)) {
      byCurrency.set(expense.currency, [])
    }
    byCurrency.get(expense.currency)!.push(expense)
  }

  const settlements: Record<string, Settlement[]> = {}

  // 对每个币种分别计算
  for (const [currency, currencyExpenses] of byCurrency) {
    const balances = calculateBalances(currencyExpenses, members)
    settlements[currency] = calculateSettlements(balances, members)
  }

  return settlements
}

/**
 * 计算每个成员的余额
 * 正数表示应收（付多了），负数表示应付（欠别人）
 */
function calculateBalances(expenses: Expense[], members: Member[]): Record<string, number> {
  const balances: Record<string, number> = {}

  // 初始化所有成员余额为 0
  for (const member of members) {
    balances[member.id] = 0
  }

  // 计算每笔支出
  for (const expense of expenses) {
    const payer = expense.payer_id
    const participants = expense.participant_ids
    const amount = expense.amount
    const perPerson = amount / participants.length

    // 付钱的人先记下付了多少
    balances[payer] = (balances[payer] || 0) + amount

    // 每个参与者减去应付的部分
    for (const participantId of participants) {
      balances[participantId] = (balances[participantId] || 0) - perPerson
    }
  }

  return balances
}

/**
 * 计算结算方案
 */
function calculateSettlements(
  balances: Record<string, number>,
  members: Member[]
): Settlement[] {
  const settlements: Settlement[] = []

  // 分离正负余额
  const debtors: { id: string; amount: number }[] = [] // 负余额（应付）
  const creditors: { id: string; amount: number }[] = [] // 正余额（应收）

  for (const [memberId, balance] of Object.entries(balances)) {
    if (balance < 0) {
      debtors.push({ id: memberId, amount: -balance })
    } else if (balance > 0) {
      creditors.push({ id: memberId, amount: balance })
    }
  }

  // 贪心算法匹配
  let i = 0 // debtors index
  let j = 0 // creditors index

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i]
    const creditor = creditors[j]

    const amount = Math.min(debtor.amount, creditor.amount)

    if (amount > 0.01) { // 忽略几分钱
      settlements.push({
        from: members.find(m => m.id === debtor.id)!.name,
        to: members.find(m => m.id === creditor.id)!.name,
        amount: Math.round(amount * 100) / 100,
        currency: '' // 由上层设置
      })
    }

    debtor.amount -= amount
    creditor.amount -= amount

    if (debtor.amount < 0.01) i++
    if (creditor.amount < 0.01) j++
  }

  return settlements
}

/**
 * 格式化金额
 */
export function formatAmount(amount: number, currency: string): string {
  const symbols: Record<string, string> = {
    CNY: '¥',
    USD: '$',
    KRW: '₩'
  }
  const symbol = symbols[currency] || currency
  return `${symbol}${amount.toFixed(2)}`
}
