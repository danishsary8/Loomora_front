import { m, useReducedMotion } from 'framer-motion'
import { Suspense, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { LoadingState } from '@/components/states'
import { runWhenIdle } from '@/lib/lazyWithPreload'
import { cn } from '@/lib/cn'
import { preloadTabPages } from '../pages'
import { pageEnterMotion } from '@/styles/motion'
import { BottomNav } from './BottomNav'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'

// Mount inside Suspense so other tabs never compete with the first route download.
function PreloadTabs() {
  useEffect(() => runWhenIdle(() => void preloadTabPages()), [])
  return null
}

/** Shell for the signed-in / guest app screens: Today, Week, Focus, Insights, Profile. */
export function AppLayout() {
  const { pathname } = useLocation()
  const reduceMotion = useReducedMotion()
  // Skip fade on initial mount so first paint and LCP stay immediate; animate client-side route changes.
  const [initialPath] = useState(pathname)
  const [hasNavigated, setHasNavigated] = useState(false)
  if (!hasNavigated && pathname !== initialPath) {
    setHasNavigated(true)
  }

  const enter = pageEnterMotion(Boolean(reduceMotion) || !hasNavigated)

  return (
    <div
      className={cn(
        'flex min-h-dvh [container-type:inline-size]',
        pathname === '/today' && 'today-shell',
        pathname === '/week' && 'week-shell',
      )}
    >
      <Sidebar />
      <div
        className={cn(
          'flex min-w-0 flex-1 flex-col',
          pathname === '/today' && 'today-shell-body',
          pathname === '/week' && 'week-shell-body',
          pathname !== '/today' && pathname !== '/week' && 'compact-app-body',
        )}
      >
        <TopBar />
        <main
          id="main"
          tabIndex={-1}
          className={cn(
            'mx-auto w-full max-w-2xl flex-1 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-2 focus-visible:outline-none min-[375px]:pl-[max(1.25rem,env(safe-area-inset-left))] min-[375px]:pr-[max(1.25rem,env(safe-area-inset-right))] [@container(min-width:48rem)]:px-6 [@container(min-width:48rem)]:pb-12 [@container(min-width:48rem)]:max-w-6xl [@container(min-width:48rem)]:pt-3 lg:px-10',
            (pathname === '/today' || pathname === '/week') &&
              '[@container(min-width:48rem)]:max-w-[96rem]',
          )}
        >
          <Suspense fallback={<LoadingState />}>
            <m.div key={pathname} {...enter}>
              <Outlet />
            </m.div>
            <PreloadTabs />
          </Suspense>
        </main>
      </div>
      <BottomNav />
    </div>
  )
}
