import { useEffect, useState } from 'react'
import Sidebar, { type Page } from './components/Sidebar'
import ChatPage from './pages/ChatPage'
import FilesPage from './pages/FilesPage'

function App() {
  // Keep the current page in the URL hash so a reload stays on it
  const [page, setPage] = useState<Page>(() => (location.hash === '#files' ? 'files' : 'chat'))

  useEffect(() => {
    history.replaceState(null, '', page === 'files' ? '#files' : location.pathname)
  }, [page])

  return (
    <div className="flex h-dvh flex-col md:flex-row">
      <Sidebar current={page} onSelect={setPage} />
      <main className="min-h-0 min-w-0 flex-1">
        {page === 'chat' ? <ChatPage onOpenDocuments={() => setPage('files')} /> : <FilesPage />}
      </main>
    </div>
  )
}

export default App
