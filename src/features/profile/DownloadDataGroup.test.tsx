import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onTestFinished } from 'vitest'
import { useSession, type DataExport } from '@/lib/api'
import { toLocalDate } from '@/lib/date'
import { API, http, HttpResponse, makeTokenResponse, makeUser, server } from '@/test/apiMocks'
import { createTestRepository, renderRoute } from '@/test/renderRoute'

interface Download {
  name: string
  file: DataExport
}

/** Records every file the page hands to the browser's download. */
function captureDownloads(): Download[] {
  const downloads: Download[] = []
  const blobs = new Map<string, Blob>()
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    const url = `blob:loomora-${blobs.size}`
    blobs.set(url, blob as Blob)
    return url
  })
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    const blob = blobs.get(this.href)
    const name = this.download
    void blob?.text().then((text) => {
      downloads.push({ name, file: JSON.parse(text) as DataExport })
    })
  })
  onTestFinished(() => {
    vi.restoreAllMocks()
  })
  return downloads
}

const row = () => screen.getByRole('button', { name: /Download my data|Preparing your file/ })

async function openProfile(repo = createTestRepository().repo) {
  renderRoute('/profile', repo)
  await screen.findByRole('heading', { level: 1, name: 'Profile' })
  await screen.findByRole('region', { name: 'Data export' })
}

describe('Download my data for guests', () => {
  it('saves everything on this device as a file, without the network', async () => {
    const downloads = captureDownloads()
    const { repo } = createTestRepository()
    await repo.create({ title: 'Read a chapter' })
    await openProfile(repo)

    expect(row()).toHaveAccessibleDescription('One file with everything on this device.')
    await userEvent.click(row())

    expect(await screen.findByText('Your file is downloading.')).toBeInTheDocument()
    await waitFor(() => expect(downloads).toHaveLength(1))
    const [download] = downloads
    expect(download?.name).toBe(`loomora-data-${toLocalDate()}.json`)
    expect(download?.file).toMatchObject({ app: 'Loomora', format_version: 1, account: null })
    expect(download?.file.todos.map(({ title }) => title)).toEqual(['Read a chapter'])
    expect(download?.file.feedback).toEqual([])
  })
})

describe('Download my data for accounts', () => {
  const user = makeUser({ name: 'Sokha', timezone: 'Asia/Phnom_Penh', survey_done: true })
  const accountFile: DataExport = {
    app: 'Loomora',
    format_version: 1,
    exported_at: '2026-12-18T02:00:00Z',
    account: user,
    todos: [],
    schedule_items: [],
    exceptions: [],
    checkins: [],
    focus_sessions: [],
    notes: [],
    daily_intentions: [{ date: '2026-12-18', text: 'Rest well' }],
    day_logs: [],
    habits: [],
    habit_checks: [],
    feedback: [{ message: 'Love it', created_at: '2026-12-17T08:00:00Z' }],
  }

  beforeEach(() => {
    useSession.getState().signIn(makeTokenResponse(user))
    server.use(
      http.get(`${API}/streak`, () =>
        HttpResponse.json({ data: { current_streak: 1, longest_streak: 1, today_counted: true } }),
      ),
    )
  })

  it('downloads the file of GET /me/export, named by the account date', async () => {
    const downloads = captureDownloads()
    let auth: string | null = null
    server.use(
      http.get(`${API}/me/export`, ({ request }) => {
        auth = request.headers.get('Authorization')
        return HttpResponse.json({ data: accountFile })
      }),
    )
    await openProfile()

    expect(row()).toHaveAccessibleDescription('One file with everything in your account.')
    await userEvent.click(row())

    expect(await screen.findByText('Your file is downloading.')).toBeInTheDocument()
    await waitFor(() => expect(downloads).toHaveLength(1))
    expect(auth).toBe('Bearer 1|test-token')
    expect(downloads[0]).toEqual({
      name: `loomora-data-${toLocalDate(new Date(), 'Asia/Phnom_Penh')}.json`,
      file: accountFile,
    })
  })

  it.each([
    [
      () => HttpResponse.json({ message: 'Too many' }, { status: 429 }),
      'You have downloaded your data a few times. Try again in an hour.',
    ],
    [
      () => HttpResponse.json({ message: 'no' }, { status: 500 }),
      'Could not prepare your file. Please try again.',
    ],
    [() => HttpResponse.error(), 'You are offline. Reconnect, then try again.'],
  ])('says what went wrong and downloads nothing (%#)', async (reply, text) => {
    const downloads = captureDownloads()
    server.use(http.get(`${API}/me/export`, reply))
    await openProfile()

    await userEvent.click(row())

    expect(await screen.findByText(text)).toBeInTheDocument()
    expect(row()).toBeEnabled()
    expect(downloads).toEqual([])
  })

  it('shows it is busy, and saves nothing once the account has signed out', async () => {
    const downloads = captureDownloads()
    let release: () => void = () => undefined
    server.use(
      http.get(`${API}/me/export`, async () => {
        await new Promise<void>((resolve) => (release = resolve))
        return HttpResponse.json({ data: accountFile })
      }),
    )
    await openProfile()

    await userEvent.click(row())
    expect(await screen.findByRole('button', { name: 'Preparing your file…' })).toBeDisabled()

    useSession.getState().signOut()
    release()

    expect(await screen.findByRole('button', { name: 'Download my data' })).toBeEnabled()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(URL.createObjectURL).not.toHaveBeenCalled()
    expect(downloads).toEqual([])
    expect(screen.queryByText('Your file is downloading.')).not.toBeInTheDocument()
  })
})
