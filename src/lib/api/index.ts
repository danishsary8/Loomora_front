import { createAssistantApi } from './assistant'
import { createAuthApi } from './auth'
import { createAccountDataApi } from './account'
import { createApiClient } from './client'
import { createFocusSessionsApi } from './focusSessions'
import { createHealthApi, useServiceStatus } from './health'
import { createNotesApi } from './notes'
import { createPushApi } from './push'
import { createScheduleApi } from './schedule'
import { useSession } from './session'
import { createTodosApi } from './todos'
import { createTrackersApi } from './trackers'

export { ApiError, type FieldErrors } from './errors'
export { useSession } from './session'
export { useServiceStatus } from './health'
export { errorMessage, errorMessageKey } from './errorMessages'
export type { GoogleIntent } from './auth'
export type { AccountDataApi } from './account'
export type { NotesApi } from './notes'
export type { ScheduleApi } from './schedule'
export type { TodosApi } from './todos'
export type { DataExport, Goal, ImportBody, StatsDayRow, StatsSummary, User } from './types'

const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1'

/** Wake the API and database without sending account details or showing an outage banner. */
export async function warmApi() {
  await fetch(`${apiBase.replace(/\/+$/, '')}/health?deep=1`, {
    credentials: 'omit',
    cache: 'no-store',
  }).catch(() => undefined)
}

/** The app's API client: base URL from `VITE_API_URL`, token from the session store. */
const client = createApiClient({
  baseUrl: apiBase,
  getToken: () => useSession.getState().token,
  getSessionVersion: () => useSession.getState().generation,
  onUnauthorized: () => useSession.getState().signOut(),
  onServiceFailure: () => useServiceStatus.getState().markDown(),
})

export const authApi = createAuthApi(client)
export const todosApi = createTodosApi(client)
export const scheduleApi = createScheduleApi(client)
export const accountDataApi = createAccountDataApi(client)
export const focusSessionsApi = createFocusSessionsApi(client)
export const notesApi = createNotesApi(client)
export const assistantApi = createAssistantApi(client)
export const pushApi = createPushApi(client)
export const healthApi = createHealthApi(client)
export const trackersApi = createTrackersApi(client)
