import { create } from 'zustand'
import type { ApiClient } from './client'

interface ServiceState {
  /** True after a request failed with a network error or a 5xx, until the API answers again. */
  down: boolean
  markDown: () => void
  markUp: () => void
}

export const useServiceStatus = create<ServiceState>((set) => ({
  down: false,
  markDown: () => set({ down: true }),
  markUp: () => set({ down: false }),
}))

export function createHealthApi(client: ApiClient) {
  return {
    /** Check API and database readiness before retrying account reads. */
    check: (signal?: AbortSignal) =>
      client.request<{ status: 'ok' }>('GET', '/health', {
        auth: false,
        query: { deep: '1' },
        signal,
      }),
  }
}
