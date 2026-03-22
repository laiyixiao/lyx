import { HomePage } from './pages/HomePage'
import { RoomPage } from './pages/RoomPage'
import { useStore } from './store/useStore'

function App() {
  const { currentRoom } = useStore()

  return (
    <div className="min-h-screen bg-gray-50">
      {currentRoom ? <RoomPage /> : <HomePage />}
    </div>
  )
}

export default App
