import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useSession } from '@/lib/api'
import { GuestScheduleRepository } from '@/lib/storage'
import { GuestNoteRepository } from '@/lib/storage/GuestNoteRepository'
import { API, http, HttpResponse, makeTokenResponse, makeUser, server } from '@/test/apiMocks'
import { createTestRepository, renderRoute } from '@/test/renderRoute'

describe('NotesPage (F-R4-02)', () => {
  it('supports guest create, edit, schedule attachment, deleted parent badge, and delete + undo', async () => {
    const { db, repo } = createTestRepository()
    const schedule = new GuestScheduleRepository({ db })
    const notesRepo = new GuestNoteRepository({ db })
    const block = await schedule.create({
      title: 'Biology',
      start_time: '09:00',
      end_time: '10:00',
      days: [0],
      starts_on: '2026-11-01',
    })
    const removedBlock = await schedule.create({
      title: 'Old seminar',
      start_time: '11:00',
      end_time: '12:00',
      days: [0],
      starts_on: '2026-11-01',
    })
    await notesRepo.create({
      id: crypto.randomUUID(),
      title: 'Orphaned note',
      body: 'Kept even after block deletion',
      schedule_item_id: removedBlock.id,
      local_date: '2026-11-23',
    })
    await schedule.delete(removedBlock.id)

    renderRoute('/notes', repo, schedule, db)

    expect(await screen.findByText('Orphaned note')).toBeInTheDocument()
    expect(screen.getByText('Schedule block removed · Nov 23')).toBeInTheDocument()

    // Create an attached note.
    await userEvent.click(screen.getByRole('button', { name: 'New note' }))
    const sheet = await screen.findByRole('dialog', { name: 'New note' })
    await userEvent.type(within(sheet).getByLabelText('Title (optional)'), 'Exam review')
    await userEvent.type(within(sheet).getByLabelText('Note (optional)'), 'Focus on chapters 1-4')
    await userEvent.selectOptions(
      within(sheet).getByLabelText('Attach to schedule block'),
      block.id,
    )
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save note' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByText('Exam review')).toBeInTheDocument()
    expect(screen.getByText('Attached to Biology')).toBeInTheDocument()

    // Filter to Attached & search.
    await userEvent.click(screen.getByRole('button', { name: 'Attached' }))
    expect(screen.getByText('Exam review')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Search notes'), 'chapters')
    expect(screen.getByText('Exam review')).toBeInTheDocument()
    expect(screen.queryByText('Orphaned note')).not.toBeInTheDocument()

    // Delete and Undo.
    await userEvent.click(screen.getByRole('button', { name: 'Delete note Exam review' }))
    const confirm = await screen.findByRole('dialog', { name: 'Delete this note?' })
    // Undo lives only in the toast after deleting; there is no list of deleted notes.
    expect(confirm).toHaveTextContent('You can undo right after deleting.')
    await userEvent.click(within(confirm).getByRole('button', { name: 'Delete note' }))
    await waitFor(() => expect(screen.queryByText('Exam review')).not.toBeInTheDocument())

    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(await screen.findByText('Exam review')).toBeInTheDocument()
  })

  it('keeps a note being written open when the backdrop is tapped by mistake', async () => {
    renderRoute('/notes')
    await userEvent.click(await screen.findByRole('button', { name: 'New note' }))
    await screen.findByRole('dialog', { name: 'New note' })

    // Nothing typed yet: a backdrop tap still closes it.
    await userEvent.click(screen.getByTestId('sheet-backdrop'))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'New note' }))
    const sheet = await screen.findByRole('dialog', { name: 'New note' })
    await userEvent.type(within(sheet).getByLabelText('Note (optional)'), 'Past papers on Friday')
    await userEvent.click(screen.getByTestId('sheet-backdrop'))
    expect(sheet).toBeInTheDocument()
    expect(within(sheet).getByLabelText('Note (optional)')).toHaveValue('Past papers on Friday')

    // Escape and the close button are deliberate, so they still close it.
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('pins, colors and tags guest notes, and filters by Pinned and by tag (F-R4-06)', async () => {
    const { db, repo } = createTestRepository()
    const schedule = new GuestScheduleRepository({ db })
    const notesRepo = new GuestNoteRepository({ db })
    await notesRepo.create({ id: crypto.randomUUID(), title: 'Plain note', tags: ['home'] })

    renderRoute('/notes', repo, schedule, db)
    expect(await screen.findByText('Plain note')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'New note' }))
    const sheet = await screen.findByRole('dialog', { name: 'New note' })
    await userEvent.type(within(sheet).getByLabelText('Title (optional)'), 'API ideas')
    await userEvent.type(within(sheet).getByLabelText(/^Tags/), '#Work, ideas')
    await userEvent.click(within(sheet).getByRole('button', { name: /Study/ }))
    await userEvent.click(within(sheet).getByLabelText('Pin to the top'))
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save note' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    const [firstHeading] = await screen.findAllByRole('heading', { level: 2 })
    if (!firstHeading) throw new Error('Expected a note heading')
    expect(firstHeading).toHaveTextContent('API ideas')
    expect(within(firstHeading).getByRole('img', { name: 'Pinned' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Show notes tagged work' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Pinned' }))
    expect(screen.getByText('API ideas')).toBeInTheDocument()
    expect(screen.queryByText('Plain note')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'All' }))
    await userEvent.click(screen.getByRole('button', { name: 'Show notes tagged home' }))
    expect(screen.getByLabelText('Search notes')).toHaveValue('#home')
    expect(screen.getByText('Plain note')).toBeInTheDocument()
    expect(screen.queryByText('API ideas')).not.toBeInTheDocument()
  })

  it('lists schedule blocks by title and time, telling same-named ones apart by days and times', async () => {
    const { db, repo } = createTestRepository()
    const schedule = new GuestScheduleRepository({ db })
    await schedule.create({ title: 'Gym', start_time: '07:00', end_time: '08:00', days: [0, 2] })
    await schedule.create({ title: 'Gym', start_time: '18:00', end_time: '19:30', days: [5] })
    await schedule.create({ title: 'Art', start_time: '12:00', end_time: '13:00', days: [3] })

    renderRoute('/notes', repo, schedule, db)
    await userEvent.click(await screen.findByRole('button', { name: 'New note' }))
    const sheet = await screen.findByRole('dialog', { name: 'New note' })
    const picker = within(sheet).getByLabelText('Attach to schedule block')

    expect(
      within(picker)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual([
      'Standalone (not attached)',
      'Art (Thu · 12:00 to 13:00)',
      'Gym (Mon, Wed · 07:00 to 08:00)',
      'Gym (Sat · 18:00 to 19:30)',
    ])
  })

  it('refuses a sixth tag in the note sheet', async () => {
    const { db, repo } = createTestRepository()
    renderRoute('/notes', repo, new GuestScheduleRepository({ db }), db)

    await userEvent.click(await screen.findByRole('button', { name: 'New note' }))
    const sheet = await screen.findByRole('dialog', { name: 'New note' })
    await userEvent.type(within(sheet).getByLabelText('Title (optional)'), 'Too many')
    await userEvent.type(within(sheet).getByLabelText(/^Tags/), 'a, b, c, d, e, f')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save note' }))
    expect(await within(sheet).findByText('Use at most 5 tags.')).toBeInTheDocument()
  })

  it('loads account notes from API, handles 410 expired restore, and recovers from load error', async () => {
    const user = makeUser({ survey_done: true })
    useSession.getState().signIn(makeTokenResponse(user))
    const noteId = crypto.randomUUID()
    let shouldFail = true
    let deleted = false

    server.use(
      http.get(`${API}/reminders/due`, () => HttpResponse.json({ data: [] })),
      http.get(`${API}/schedule/items`, () => HttpResponse.json({ data: [] })),
      http.get(`${API}/notes`, () => {
        if (shouldFail) return HttpResponse.json({ message: 'Down' }, { status: 500 })
        return HttpResponse.json({
          data: deleted
            ? []
            : [
                {
                  id: noteId,
                  title: 'Account note',
                  body: 'Synced text',
                  schedule_item_id: null,
                  local_date: null,
                  created_at: '2026-11-26T09:00:00.000Z',
                  updated_at: '2026-11-26T09:00:00.000Z',
                },
              ],
          links: { prev: null, next: null },
          meta: { current_page: 1, per_page: 50 },
        })
      }),
      http.delete(`${API}/notes/${noteId}`, () => {
        deleted = true
        return new HttpResponse(null, { status: 204 })
      }),
      http.post(`${API}/notes/${noteId}/restore`, () =>
        HttpResponse.json({ message: 'Expired' }, { status: 410 }),
      ),
    )

    renderRoute('/notes')

    expect(
      await screen.findByText('Loomora is having trouble right now. Please try again in a moment.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'New note' })).not.toBeInTheDocument()
    shouldFail = false
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('Account note')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'New note' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit note Account note' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Delete note Account note' }))
    const confirm = await screen.findByRole('dialog', { name: 'Delete this note?' })
    await userEvent.click(within(confirm).getByRole('button', { name: 'Delete note' }))

    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(
      await screen.findByText('The 7-day undo window for this note has expired.'),
    ).toBeInTheDocument()
  })

  it('offers the latest version or a new note when an edit conflicts (F-R4-05)', async () => {
    const user = makeUser({ survey_done: true })
    useSession.getState().signIn(makeTokenResponse(user))
    const noteId = crypto.randomUUID()
    const base = {
      id: noteId,
      title: 'Shared note',
      body: 'Original',
      schedule_item_id: null,
      local_date: null,
      revision: 2,
      created_at: '2026-11-26T09:00:00.000Z',
      updated_at: '2026-11-26T09:00:00.000Z',
    }
    const latest = { ...base, body: 'Changed on phone', revision: 3 }
    let patchBody: unknown
    let created: unknown

    server.use(
      http.get(`${API}/reminders/due`, () => HttpResponse.json({ data: [] })),
      http.get(`${API}/schedule/items`, () => HttpResponse.json({ data: [] })),
      http.get(`${API}/notes`, () =>
        HttpResponse.json({
          data: [created ? latest : base],
          links: { prev: null, next: null },
          meta: { current_page: 1, per_page: 50 },
        }),
      ),
      http.get(`${API}/notes/${noteId}`, () => HttpResponse.json({ data: latest })),
      http.patch(`${API}/notes/${noteId}`, async ({ request }) => {
        patchBody = await request.json()
        return HttpResponse.json({ message: 'Changed' }, { status: 409 })
      }),
      http.post(`${API}/notes`, async ({ request }) => {
        created = await request.json()
        return HttpResponse.json(
          { data: { ...base, ...(created as object), revision: 1 } },
          { status: 201 },
        )
      }),
    )

    renderRoute('/notes')

    await userEvent.click(await screen.findByRole('button', { name: 'Edit note Shared note' }))
    const editor = await screen.findByRole('dialog', { name: 'Edit note' })
    const bodyField = within(editor).getByLabelText('Note (optional)')
    await userEvent.clear(bodyField)
    await userEvent.type(bodyField, 'Mine')
    await userEvent.click(within(editor).getByRole('button', { name: 'Save note' }))

    const conflict = await screen.findByRole('dialog', {
      name: 'This note changed on another device',
    })
    expect(patchBody).toMatchObject({ body: 'Mine', expected_revision: 2 })
    expect(within(conflict).getByRole('button', { name: 'Use the latest version' })).toBeVisible()
    await userEvent.click(within(conflict).getByRole('button', { name: 'Save mine as a new note' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(created).toMatchObject({ title: 'Shared note', body: 'Mine' })
    expect((created as { id: string }).id).not.toBe(noteId)
  })

  it('shows a single primary New note button when empty and hides creation for offline accounts while keeping guest offline creation', async () => {
    const onLineSpy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    try {
      // Guest offline: single New note button in empty state remains usable.
      const { db, repo } = createTestRepository()
      const schedule = new GuestScheduleRepository({ db })
      const guestView = renderRoute('/notes', repo, schedule, db)

      expect(await screen.findByText('No notes yet')).toBeInTheDocument()
      expect(screen.getAllByRole('button', { name: 'New note' })).toHaveLength(1)
      guestView.unmount()

      // Account offline: hides New note button and displays offline card.
      const user = makeUser({ survey_done: true })
      useSession.getState().signIn(makeTokenResponse(user))
      renderRoute('/notes')

      expect(await screen.findByText('Notes are unavailable offline')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'New note' })).not.toBeInTheDocument()
    } finally {
      onLineSpy.mockRestore()
    }
  })

  it('narrows by tag as you type after #, without emptying the list first', async () => {
    const { db, repo } = createTestRepository()
    const schedule = new GuestScheduleRepository({ db })
    const notesRepo = new GuestNoteRepository({ db })
    await notesRepo.create({ id: crypto.randomUUID(), title: 'Revise algebra', tags: ['math'] })
    await notesRepo.create({ id: crypto.randomUUID(), title: 'Gym plan', tags: ['health'] })

    renderRoute('/notes', repo, schedule, db)
    expect(await screen.findByText('Revise algebra')).toBeInTheDocument()
    const search = screen.getByLabelText('Search notes')

    await userEvent.type(search, '#')
    expect(screen.getByText('Revise algebra')).toBeInTheDocument()
    expect(screen.getByText('Gym plan')).toBeInTheDocument()

    await userEvent.type(search, 'ma')
    expect(screen.getByText('Revise algebra')).toBeInTheDocument()
    expect(screen.queryByText('Gym plan')).not.toBeInTheDocument()
  })
})
