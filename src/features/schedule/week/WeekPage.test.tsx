import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { GuestDatabase } from '@/lib/storage/db'
import { GuestScheduleRepository } from '@/lib/storage'
import { createTestRepository, renderRoute } from '@/test/renderRoute'
import type { Weekday } from '../types'

let schedule: GuestScheduleRepository
let db: GuestDatabase

beforeEach(() => {
  db = createTestRepository().db
  schedule = new GuestScheduleRepository({ db })
})

afterEach(async () => {
  await db.delete()
})

async function openWeek() {
  renderRoute('/week', undefined, schedule)
  await screen.findByRole('heading', { level: 1, name: 'Week' })
}

const day = (name: string) => screen.getByRole('region', { name })

async function seed(title: string, days: Weekday[], start = '09:00', end = '10:00') {
  return schedule.create({ title, start_time: start, end_time: end, days })
}

describe('Week screen', () => {
  it('shows an empty state with an add button', async () => {
    await openWeek()
    expect(await screen.findByText('Build your week')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Add to my schedule' }))
    expect(await screen.findByRole('dialog', { name: 'Add to my schedule' })).toBeInTheDocument()
  })

  // Label in name (WCAG 2.5.3): the visible "Now" badge must read as its own word.
  it('keeps the live block title and its Now badge apart in the visible text', async () => {
    await seed('Lecture', [0, 1, 2, 3, 4, 5, 6], '00:00', '23:59')
    await openWeek()
    const live = await screen.findByRole('button', { name: /^Edit Lecture, now,/ })
    expect(live.textContent).toContain('Lecture Now')
  })

  it('lists each item under every day it repeats on, earliest first', async () => {
    await seed('Lecture', [0, 2], '10:00', '11:00')
    await seed('Gym', [0], '07:00', '08:00')
    await openWeek()
    const monday = await screen.findByRole('region', { name: 'Monday' })
    const buttons = within(monday).getAllByRole('button', { name: /^Edit / })
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Edit Gym, 07:00 to 08:00, Other',
      'Edit Lecture, 10:00 to 11:00, Other',
    ])
    expect(within(day('Wednesday')).getByText('Lecture')).toBeInTheDocument()
    expect(within(day('Tuesday')).getByText('Nothing planned.')).toBeInTheDocument()
  })

  it('adds an item for several days with the + button', async () => {
    await seed('Existing', [4])
    await openWeek()
    await userEvent.click(await screen.findByRole('button', { name: 'Add to my schedule' }))
    const sheet = screen.getByRole('dialog')
    await userEvent.type(within(sheet).getByLabelText('Title'), 'Class')
    for (const name of ['Monday', 'Tuesday', 'Wednesday']) {
      await userEvent.click(within(sheet).getByRole('button', { name }))
    }
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    for (const name of ['Monday', 'Tuesday', 'Wednesday']) {
      expect(await within(day(name)).findByText('Class')).toBeInTheDocument()
    }
    expect(within(day('Thursday')).queryByText('Class')).not.toBeInTheDocument()
  })

  it('edits all repeats when an item is tapped', async () => {
    await seed('Lecture', [0, 1])
    await openWeek()
    await userEvent.click(
      await within(await findDay('Monday')).findByRole('button', { name: /Lecture/ }),
    )
    const sheet = screen.getByRole('dialog', { name: 'Edit schedule item' })
    const title = within(sheet).getByLabelText('Title')
    await userEvent.clear(title)
    await userEvent.type(title, 'Seminar')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }))
    expect(await within(day('Tuesday')).findByText('Seminar')).toBeInTheDocument()
    expect(within(day('Monday')).getByText('Seminar')).toBeInTheDocument()
  })

  it('deletes an item with a 5-second undo window', async () => {
    await seed('Lecture', [0])
    await openWeek()
    await userEvent.click(
      await within(await findDay('Monday')).findByRole('button', { name: /Lecture/ }),
    )
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }),
    )
    expect(await screen.findByText('Deleted “Lecture”')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Edit Lecture/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await screen.findByRole('button', { name: /^Edit Lecture/ })).toBeInTheDocument()
    expect(await schedule.listItems()).toHaveLength(1)
  })

  describe('Copy day to...', () => {
    it('copies a day onto the chosen days', async () => {
      await seed('Lecture', [0])
      await seed('Gym', [0, 2])
      await openWeek()
      await userEvent.click(await screen.findByRole('button', { name: 'Copy Monday to…' }))
      const sheet = screen.getByRole('dialog', { name: 'Copy Monday to…' })
      const copy = within(sheet).getByRole('button', { name: 'Copy' })
      expect(copy).toBeDisabled()
      expect(within(sheet).queryByRole('button', { name: 'Monday' })).not.toBeInTheDocument()
      await userEvent.click(within(sheet).getByRole('button', { name: 'Tuesday' }))
      await userEvent.click(within(sheet).getByRole('button', { name: 'Friday' }))
      await userEvent.click(copy)
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      for (const name of ['Tuesday', 'Friday']) {
        expect(await within(day(name)).findByText('Lecture')).toBeInTheDocument()
        expect(within(day(name)).getByText('Gym')).toBeInTheDocument()
      }
      expect(within(day('Wednesday')).queryByText('Lecture')).not.toBeInTheDocument()
    })

    it('confirms where the day was copied, in week order, once the sheet closes', async () => {
      await seed('Lecture', [0])
      await openWeek()
      await userEvent.click(await screen.findByRole('button', { name: 'Copy Monday to…' }))
      const sheet = screen.getByRole('dialog', { name: 'Copy Monday to…' })
      await userEvent.click(within(sheet).getByRole('button', { name: 'Friday' }))
      await userEvent.click(within(sheet).getByRole('button', { name: 'Tuesday' }))
      await userEvent.click(within(sheet).getByRole('button', { name: 'Copy' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      const note = await screen.findByText('Copied Monday to Tuesday and Friday.')
      expect(note.closest('[role="status"]')).not.toBeNull()
    })

    it('is offered only on days that have items', async () => {
      await seed('Lecture', [0])
      await openWeek()
      await screen.findByRole('region', { name: 'Monday' })
      expect(screen.getAllByRole('button', { name: /^Copy .* to…$/ })).toHaveLength(1)
    })
  })

  describe('phone layout', () => {
    it('has a day strip, today selected, and a week overview toggle', async () => {
      await seed('Lecture', [0])
      await openWeek()
      const strip = await screen.findByRole('group', { name: 'Days of the week' })
      const pressed = within(strip).getAllByRole('button', { pressed: true })
      expect(pressed).toHaveLength(1)
      await userEvent.click(within(strip).getByRole('button', { name: 'Tuesday' }))
      expect(within(strip).getByRole('button', { name: 'Tuesday' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      const view = screen.getByRole('group', { name: 'Schedule view' })
      expect(within(view).getByRole('button', { name: 'Single day' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      await userEvent.click(within(view).getByRole('button', { name: 'Week overview' }))
      expect(within(view).getByRole('button', { name: 'Week overview' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      expect(within(view).getByRole('button', { name: 'Single day' })).toHaveAttribute(
        'aria-pressed',
        'false',
      )
      expect(strip).toHaveClass('hidden')
      for (const name of ['Monday', 'Tuesday', 'Sunday'])
        expect(day(name)).not.toHaveClass('hidden')
    })

    it('marks today in the strip and its day panel', async () => {
      await seed('Lecture', [0])
      await openWeek()
      const strip = await screen.findByRole('group', { name: 'Days of the week' })
      const current = within(strip)
        .getAllByRole('button')
        .filter((button) => button.getAttribute('aria-current') === 'date')
      expect(current).toHaveLength(1)
      expect(current[0]).toHaveAttribute('aria-pressed', 'true')
      const name = current[0]?.textContent?.match(/[A-Z][a-z]+day/)?.[0] ?? ''
      expect(day(name)).toHaveAttribute('aria-current', 'date')
      expect(within(day(name)).getByText('Today')).toBeInTheDocument()
      expect(
        screen.getAllByRole('region').filter((r) => r.getAttribute('aria-current') === 'date'),
      ).toHaveLength(1)
    })

    it('keeps day strip and view controls at touch size', async () => {
      await seed('Lecture', [0])
      await openWeek()
      const strip = await screen.findByRole('group', { name: 'Days of the week' })
      for (const button of within(strip).getAllByRole('button')) {
        expect(button).toHaveClass('min-h-touch', 'min-w-touch')
      }
      const view = screen.getByRole('group', { name: 'Schedule view' })
      for (const button of within(view).getAllByRole('button')) {
        expect(button).toHaveClass('min-h-touch')
      }
      expect(screen.getByRole('button', { name: 'Copy Monday to…' })).toHaveClass('min-h-touch')
    })
  })

  describe('Elemental schedule cards', () => {
    it('shows the start, length, time range and category in text', async () => {
      await schedule.create({
        title: 'Run',
        start_time: '06:30',
        end_time: '07:15',
        days: [0],
        category: 'health',
      })
      await openWeek()
      const monday = await findDay('Monday')
      const start = await within(monday).findByText('06:30', { selector: '.text-sm' })
      expect(start.parentElement).toHaveClass('tabular-nums')
      expect(within(monday).getByText('45m', { selector: '.text-xs' })).toBeInTheDocument()
      expect(within(monday).getByText('06:30 to 07:15', { exact: false })).toBeInTheDocument()
      expect(within(monday).getByText('1 item')).toBeInTheDocument()
      const card = within(monday).getByRole('button', { name: 'Edit Run, 06:30 to 07:15, Health' })
      expect(card).toHaveClass('bg-category-health', 'border-hairline')
      expect(card).toHaveClass('motion-reduce:active:scale-100')
    })

    it('sums the week and marks the days that have blocks in the strip', async () => {
      await schedule.create({
        title: 'Run',
        start_time: '06:30',
        end_time: '07:30',
        days: [0, 2],
        category: 'health',
      })
      await openWeek()
      expect(await screen.findByText('2 blocks, 2h planned')).toBeInTheDocument()
      const strip = screen.getByRole('group', { name: 'Days of the week' })
      expect(within(strip).getByRole('button', { name: 'Monday' })).not.toHaveClass('after:hidden')
      expect(within(strip).getByRole('button', { name: 'Tuesday' })).toHaveClass('after:hidden')
    })

    it('counts items per day and shows a placeholder on free days', async () => {
      await seed('Lecture', [0])
      await seed('Gym', [0])
      await openWeek()
      expect(await within(await findDay('Monday')).findByText('2 items')).toBeInTheDocument()
      expect(within(day('Tuesday')).getByText('0 items')).toBeInTheDocument()
      expect(within(day('Tuesday')).getByText('Nothing planned.')).toBeInTheDocument()
    })
  })

  describe('keyboard', () => {
    it('opens an item and copies a day without a pointer', async () => {
      await seed('Lecture', [0])
      await openWeek()
      const card = await within(await findDay('Monday')).findByRole('button', {
        name: /^Edit Lecture/,
      })
      card.focus()
      await userEvent.keyboard('{Enter}')
      const sheet = await screen.findByRole('dialog', { name: 'Edit schedule item' })
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(sheet).not.toBeInTheDocument())

      screen.getByRole('button', { name: 'Copy Monday to…' }).focus()
      await userEvent.keyboard('{Enter}')
      const copy = await screen.findByRole('dialog', { name: 'Copy Monday to…' })
      within(copy).getByRole('button', { name: 'Thursday' }).focus()
      await userEvent.keyboard(' ')
      within(copy).getByRole('button', { name: 'Copy' }).focus()
      await userEvent.keyboard('{Enter}')
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(await within(day('Thursday')).findByText('Lecture')).toBeInTheDocument()
    })
  })

  describe('states', () => {
    it('shows a loading skeleton while the schedule loads', async () => {
      vi.spyOn(schedule, 'listItems').mockReturnValue(new Promise(() => {}))
      await openWeek()
      expect(screen.getByRole('status', { busy: true })).toHaveTextContent('Loading…')
      expect(screen.queryByRole('group', { name: 'Days of the week' })).not.toBeInTheDocument()
    })

    it('shows an error with a working retry', async () => {
      const list = vi.spyOn(schedule, 'listItems').mockRejectedValue(new Error('boom'))
      await openWeek()
      expect(await screen.findByRole('alert', {}, { timeout: 5000 })).toHaveTextContent(
        'Something went wrong',
      )
      list.mockRestore()
      await seed('Lecture', [0])
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
      expect(await within(await findDay('Monday')).findByText('Lecture')).toBeInTheDocument()
    })
  })
})

function findDay(name: string) {
  return screen.findByRole('region', { name })
}
