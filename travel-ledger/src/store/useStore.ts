import { create } from 'zustand'

export interface Member {
  id: string
  room_id: string
  name: string
  joined_at: string
}

export interface Expense {
  id: string
  room_id: string
  payer_id: string
  amount: number
  currency: 'CNY' | 'USD' | 'KRW'
  description: string
  category?: string
  participant_ids: string[]
  created_at: string
}

export interface Room {
  id: string
  code: string
  name: string
  pin_code?: string
  created_at: string
}

interface AppState {
  // 当前房间
  currentRoom: Room | null
  // 当前成员
  currentMember: Member | null
  // 成员列表
  members: Member[]
  // 支出列表
  expenses: Expense[]
  // 加载状态
  loading: boolean
  // 错误
  error: string | null

  // Actions
  setCurrentRoom: (room: Room | null) => void
  setCurrentMember: (member: Member | null) => void
  setMembers: (members: Member[]) => void
  addMember: (member: Member) => void
  setExpenses: (expenses: Expense[]) => void
  addExpense: (expense: Expense) => void
  removeExpense: (id: string) => void
  setLoading: (loading: boolean) => void
  setError: (error: string | null) => void
  clear: () => void
}

export const useStore = create<AppState>((set) => ({
  // 初始状态
  currentRoom: null,
  currentMember: null,
  members: [],
  expenses: [],
  loading: false,
  error: null,

  // Actions
  setCurrentRoom: (room) => set({ currentRoom: room }),
  setCurrentMember: (member) => set({ currentMember: member }),
  setMembers: (members) => set({ members }),
  addMember: (member) => set((state) => ({ members: [...state.members, member] })),
  setExpenses: (expenses) => set({ expenses }),
  addExpense: (expense) => set((state) => ({ expenses: [...state.expenses, expense] })),
  removeExpense: (id) => set((state) => ({
    expenses: state.expenses.filter(e => e.id !== id)
  })),
  setLoading: (loading) => set({ loading }),
  setError: (error) => set({ error }),
  clear: () => set({
    currentRoom: null,
    currentMember: null,
    members: [],
    expenses: [],
    error: null
  })
}))
