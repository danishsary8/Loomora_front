import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { todoKeys } from '@/features/todos/todoKeys'
import { todosApi, useSession, warmApi } from '@/lib/api'
import { toLocalDate } from '@/lib/date'
import { ServerTodoRepository } from '@/lib/storage'
import { createQueryClient } from './queryClient'
import { AppProviders } from './AppProviders'
import { routes } from './routes'
import { TodayPage } from './pages'

const client = createQueryClient()

// Start the same query Today observes while its lazy route is still downloading.
function preloadToday() {
  const isToday = /^\/today\/?$/.test(window.location.pathname)
  if (isToday) void TodayPage.preload()

  const { token, user, generation } = useSession.getState()
  if (!token) return
  // The landing page may stay open indefinitely. Warm the server without caching stale tasks.
  if (window.location.pathname === '/') {
    void warmApi()
    return
  }
  if (!isToday) return

  const date = toLocalDate(new Date(), user?.timezone)
  const todos = new ServerTodoRepository(todosApi)
  void client.prefetchQuery({
    queryKey: todoKeys.today(date, generation),
    queryFn: () => {
      if (useSession.getState().generation !== generation) throw new Error('Session changed')
      return todos.listForDate(date)
    },
  })
}

preloadToday()
const router = createBrowserRouter(routes)

export function App() {
  return (
    <AppProviders queryClient={client}>
      <RouterProvider router={router} />
    </AppProviders>
  )
}
