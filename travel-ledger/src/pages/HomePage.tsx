import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useStore } from '../store/useStore'
import type { Room } from '../store/useStore'

export function HomePage() {
  const { setCurrentRoom, setCurrentMember, addMember } = useStore()
  const [isCreating, setIsCreating] = useState(true)
  const [roomName, setRoomName] = useState('')
  const [roomCode, setRoomCode] = useState('')
  const [memberName, setMemberName] = useState('')
  const [pinCode, setPinCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // 创建房间
  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      // 生成 6 位随机代码
      const code = generateRoomCode()

      const { data: room, error } = await supabase
        .from('rooms')
        .insert({
          code,
          name: roomName,
          pin_code: pinCode || null
        })
        .select()
        .single()

      if (error) throw error

      // 创建成功后，自动以创建者身份加入
      await joinRoom(room, memberName)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  // 加入房间
  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      const { data: room, error } = await supabase
        .from('rooms')
        .select()
        .eq('code', roomCode.toUpperCase())
        .single()

      if (error) throw new Error('房间不存在')

      // 检查是否需要 PIN 码
      if (room.pin_code && room.pin_code !== pinCode) {
        throw new Error('PIN 码错误')
      }

      await joinRoom(room, memberName)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  // 加入房间的通用逻辑
  const joinRoom = async (room: Room, name: string) => {
    // 添加成员
    const { data: member, error: memberError } = await supabase
      .from('members')
      .insert({
        room_id: room.id,
        name
      })
      .select()
      .single()

    if (memberError) {
      if (memberError.code === '23505') { // 唯一约束冲突
        // 名字已存在，直接查询
        const { data: existingMember } = await supabase
          .from('members')
          .select()
          .eq('room_id', room.id)
          .eq('name', name)
          .single()

        if (existingMember) {
          setCurrentRoom(room)
          setCurrentMember(existingMember)
          return
        }
      }
      throw memberError
    }

    setCurrentRoom(room)
    addMember(member)
  }

  // 生成 6 位随机代码
  const generateRoomCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // 去掉易混淆的字符
    let code = ''
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length))
    }
    return code
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-lg p-8">
        <h1 className="text-3xl font-bold text-center mb-2 text-gray-800">
          旅行记账本
        </h1>
        <p className="text-center text-gray-500 mb-8">
          轻松记录旅行支出，自动 AA 分摊
        </p>

        {/* 切换创建/加入 */}
        <div className="flex mb-6 bg-gray-100 rounded-lg p-1">
          <button
            className={`flex-1 py-2 rounded-md text-sm font-medium transition-colors ${
              isCreating
                ? 'bg-white text-gray-800 shadow'
                : 'text-gray-500'
            }`}
            onClick={() => setIsCreating(true)}
          >
            创建账本
          </button>
          <button
            className={`flex-1 py-2 rounded-md text-sm font-medium transition-colors ${
              !isCreating
                ? 'bg-white text-gray-800 shadow'
                : 'text-gray-500'
            }`}
            onClick={() => setIsCreating(false)}
          >
            加入账本
          </button>
        </div>

        {/* 错误提示 */}
        {error && (
          <div className="mb-4 p-3 bg-red-50 text-red-600 rounded-lg text-sm">
            {error}
          </div>
        )}

        {/* 创建房间表单 */}
        {isCreating && (
          <form onSubmit={handleCreateRoom} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                账本名称
              </label>
              <input
                type="text"
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder="例如：大理旅行"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                你的名字
              </label>
              <input
                type="text"
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                placeholder="例如：张三"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                PIN 码（可选）
              </label>
              <input
                type="password"
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value)}
                placeholder="4 位数字"
                maxLength={4}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {loading ? '创建中...' : '创建账本'}
            </button>
          </form>
        )}

        {/* 加入房间表单 */}
        {!isCreating && (
          <form onSubmit={handleJoinRoom} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                房间代码
              </label>
              <input
                type="text"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                placeholder="6 位代码"
                maxLength={6}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent uppercase tracking-widest text-center text-lg"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                你的名字
              </label>
              <input
                type="text"
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                placeholder="例如：张三"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                PIN 码（如有）
              </label>
              <input
                type="password"
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value)}
                placeholder="4 位数字"
                maxLength={4}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {loading ? '加入中...' : '加入账本'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
