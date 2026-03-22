import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { useStore } from '../store/useStore'
import type { Expense, Member } from '../store/useStore'
import { calculateAA, formatAmount } from '../utils/aaCalculator'

export function RoomPage() {
  const {
    currentRoom,
    currentMember,
    members,
    setMembers,
    expenses,
    setExpenses,
    addExpense,
    removeExpense,
    clear
  } = useStore()

  const [showAddExpense, setShowAddExpense] = useState(false)
  const [showSettlements, setShowSettlements] = useState(false)

  // 加载房间数据
  useEffect(() => {
    if (!currentRoom) return

    // 加载成员列表
    loadMembers()

    // 加载支出列表
    loadExpenses()

    // 订阅实时变化
    const expensesSubscription = supabase
      .channel('expenses')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'expenses',
          filter: `room_id=eq.${currentRoom.id}`
        },
        async (payload) => {
          if (payload.eventType === 'INSERT') {
            // 加载完整的支出数据（包含 payer 名字）
            const { data } = await supabase
              .from('expenses')
              .select('*, members(name)')
              .eq('id', payload.new.id)
              .single()
            if (data) {
              addExpense({
                ...data,
                payer_name: data.members?.name || ''
              } as any)
            }
          } else if (payload.eventType === 'DELETE') {
            removeExpense(payload.old.id)
          }
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(expensesSubscription)
    }
  }, [currentRoom])

  const loadMembers = async () => {
    if (!currentRoom) return

    const { data, error } = await supabase
      .from('members')
      .select()
      .eq('room_id', currentRoom.id)

    if (error) {
      console.error('Failed to load members:', error)
      return
    }

    setMembers(data)
  }

  const loadExpenses = async () => {
    if (!currentRoom) return

    const { data, error } = await supabase
      .from('expenses')
      .select('*, members(name)')
      .eq('room_id', currentRoom.id)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Failed to load expenses:', error)
      return
    }

    // 添加 payer_name 到支出数据
    const expensesWithPayer = data.map((expense: any) => ({
      ...expense,
      payer_name: expense.members?.name || ''
    }))

    setExpenses(expensesWithPayer)
  }

  const handleLogout = () => {
    clear()
  }

  return (
    <div className="min-h-screen pb-20">
      {/* 头部 */}
      <header className="bg-white shadow-sm sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-gray-800">
              {currentRoom?.name}
            </h1>
            <p className="text-sm text-gray-500">
              房间代码：{currentRoom?.code}
            </p>
          </div>
          <button
            onClick={handleLogout}
            className="text-sm text-gray-500 hover:text-gray-700"
          >
            退出
          </button>
        </div>
      </header>

      {/* 成员列表 */}
      <section className="bg-white border-b">
        <div className="max-w-2xl mx-auto px-4 py-3">
          <div className="flex flex-wrap gap-2">
            {members.map((member) => (
              <span
                key={member.id}
                className={`px-3 py-1 rounded-full text-sm ${
                  member.id === currentMember?.id
                    ? 'bg-blue-100 text-blue-700'
                    : 'bg-gray-100 text-gray-600'
                }`}
              >
                {member.name}
                {member.id === currentMember?.id && ' (我)'}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 支出列表 */}
      <main className="max-w-2xl mx-auto px-4 py-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-800">支出记录</h2>
          <button
            onClick={() => setShowAddExpense(true)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700"
          >
            + 记一笔
          </button>
        </div>

        {expenses.length === 0 ? (
          <div className="text-center py-12 text-gray-400">
            还没有支出记录，点击"记一笔"开始记账
          </div>
        ) : (
          <div className="space-y-3">
            {expenses.map((expense) => (
              <ExpenseCard
                key={expense.id}
                expense={expense as any}
                members={members}
                currentMember={currentMember!}
                onDelete={handleDeleteExpense}
              />
            ))}
          </div>
        )}
      </main>

      {/* 底部操作栏 */}
      <footer className="fixed bottom-0 left-0 right-0 bg-white border-t shadow-lg">
        <div className="max-w-2xl mx-auto px-4 py-3 flex gap-3">
          <button
            onClick={() => setShowSettlements(true)}
            className="flex-1 py-3 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700"
          >
            查看 AA 账单
          </button>
        </div>
      </footer>

      {/* 添加支出弹窗 */}
      {showAddExpense && (
        <AddExpenseModal
          members={members}
          currentMember={currentMember!}
          roomId={currentRoom!.id}
          onClose={() => setShowAddExpense(false)}
          onAdd={addExpense}
        />
      )}

      {/* AA 账单弹窗 */}
      {showSettlements && (
        <SettlementModal
          expenses={expenses as any[]}
          members={members}
          onClose={() => setShowSettlements(false)}
        />
      )}
    </div>
  )

  async function handleDeleteExpense(id: string) {
    const { error } = await supabase.from('expenses').delete().eq('id', id)
    if (error) {
      alert('删除失败')
    }
  }
}

// 支出卡片组件
function ExpenseCard({
  expense,
  members,
  currentMember,
  onDelete
}: {
  expense: Expense & { payer_name: string }
  members: Member[]
  currentMember: Member
  onDelete: (id: string) => void
}) {
  const currencySymbols: Record<string, string> = {
    CNY: '¥',
    USD: '$',
    KRW: '₩'
  }

  const participantNames = expense.participant_ids
    .map((id) => members.find((m) => m.id === id)?.name)
    .filter(Boolean)
    .join('、')

  const canDelete = expense.payer_id === currentMember.id

  return (
    <div className="bg-white rounded-xl shadow-sm border p-4">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-lg font-bold text-gray-800">
              {currencySymbols[expense.currency] || expense.currency}
              {expense.amount.toFixed(2)}
            </span>
            <span className="text-xs px-2 py-0.5 bg-gray-100 text-gray-600 rounded">
              {expense.currency}
            </span>
          </div>
          <p className="text-gray-600 mb-2">{expense.description}</p>
          <div className="text-sm text-gray-500">
            <span>{expense.payer_name} 支付</span>
            {expense.participant_ids.length < members.length && (
              <span> · 分摊：{participantNames}</span>
            )}
          </div>
        </div>
        {canDelete && (
          <button
            onClick={() => onDelete(expense.id)}
            className="text-gray-400 hover:text-red-500 p-1"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </button>
        )}
      </div>
    </div>
  )
}

// 添加支出弹窗
function AddExpenseModal({
  members,
  currentMember,
  roomId,
  onClose,
  onAdd
}: {
  members: Member[]
  currentMember: Member
  roomId: string
  onClose: () => void
  onAdd: (expense: any) => void
}) {
  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState<'CNY' | 'USD' | 'KRW'>('CNY')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('餐饮')
  const [participants, setParticipants] = useState<string[]>(
    members.map((m) => m.id)
  )
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (participants.length === 0) {
      alert('请至少选择一人分摊')
      return
    }

    setLoading(true)

    const { data, error } = await supabase
      .from('expenses')
      .insert({
        room_id: roomId,
        payer_id: currentMember.id,
        amount: parseFloat(amount),
        currency,
        description,
        category,
        participant_ids: participants
      })
      .select('*, members(name)')
      .single()

    if (error) {
      alert('添加失败')
      setLoading(false)
      return
    }

    onAdd({
      ...data,
      payer_name: currentMember.name
    })

    setLoading(false)
    onClose()
  }

  const toggleParticipant = (memberId: string) => {
    setParticipants((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId]
    )
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-end sm:items-center justify-center z-50">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b px-4 py-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">记一笔</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          {/* 金额 */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              金额
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                required
              />
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as any)}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="CNY">CNY 人民币</option>
                <option value="USD">USD 美元</option>
                <option value="KRW">KRW 韩元</option>
              </select>
            </div>
          </div>

          {/* 用途 */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              用途
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="例如：午餐、打车"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              required
            />
          </div>

          {/* 分类 */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              分类
            </label>
            <div className="flex flex-wrap gap-2">
              {['餐饮', '交通', '住宿', '购物', '门票', '其他'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1 rounded-full text-sm ${
                    category === cat
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* 分摊人 */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              参与分摊
            </label>
            <div className="flex flex-wrap gap-2">
              {members.map((member) => (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => toggleParticipant(member.id)}
                  className={`px-3 py-1 rounded-full text-sm ${
                    participants.includes(member.id)
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {member.name}
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-500 mt-1">
              点击选择/取消，默认全选
            </p>
          </div>

          {/* 提交按钮 */}
          <button
            type="submit"
            disabled={loading || !amount || !description}
            className="w-full py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? '保存中...' : '保存'}
          </button>
        </form>
      </div>
    </div>
  )
}

// AA 账单弹窗
function SettlementModal({
  expenses,
  members,
  onClose
}: {
  expenses: (Expense & { payer_name: string })[]
  members: Member[]
  onClose: () => void
}) {
  const settlementsByCurrency = calculateAA(expenses, members)

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-end sm:items-center justify-center z-50">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b px-4 py-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">AA 账单</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-4">
          {Object.keys(settlementsByCurrency).length === 0 ? (
            <div className="text-center py-8 text-gray-400">
              暂无账单数据
            </div>
          ) : (
            <div className="space-y-6">
              {Object.entries(settlementsByCurrency).map(([currency, settlements]) => (
                <div key={currency}>
                  <h3 className="font-medium text-gray-700 mb-3">
                    {currency === 'CNY' && '人民币'}
                    {currency === 'USD' && '美元'}
                    {currency === 'KRW' && '韩元'}
                  </h3>
                  {settlements.length === 0 ? (
                    <p className="text-sm text-gray-500">账目已平，无需转账</p>
                  ) : (
                    <div className="space-y-2">
                      {settlements.map((settlement, index) => (
                        <div
                          key={index}
                          className="flex items-center justify-between bg-gray-50 rounded-lg p-3"
                        >
                          <span className="text-gray-700">
                            {settlement.from} 给 {settlement.to}
                          </span>
                          <span className="font-bold text-gray-800">
                            {formatAmount(settlement.amount, currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* 支出统计 */}
          <div className="mt-6 pt-6 border-t">
            <h3 className="font-medium text-gray-700 mb-3">支出统计</h3>
            <div className="space-y-2">
              {members.map((member) => {
                const paidByCurrency = expenses
                  .filter((e) => e.payer_id === member.id)
                  .reduce((acc, e) => {
                    acc[e.currency] = (acc[e.currency] || 0) + e.amount
                    return acc
                  }, {} as Record<string, number>)

                return (
                  <div
                    key={member.id}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="text-gray-600">{member.name}</span>
                    <div className="text-gray-800">
                      {Object.entries(paidByCurrency).map(([currency, amount]) => (
                        <span key={currency} className="ml-2">
                          {formatAmount(amount, currency)}
                        </span>
                      ))}
                      {Object.keys(paidByCurrency).length === 0 && (
                        <span className="text-gray-400">¥0.00</span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
