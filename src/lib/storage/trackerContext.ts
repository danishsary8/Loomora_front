import { createContext, useContext } from 'react'
import type { TrackerRepository } from '@/features/trackers/types'

export const TrackerRepositoryContext = createContext<TrackerRepository | null>(null)

/** The active tracker source (guest or account). */
export function useTrackerRepository(): TrackerRepository {
  const repo = useContext(TrackerRepositoryContext)
  if (!repo) throw new Error('useTrackerRepository must be used inside <AppProviders>')
  return repo
}
