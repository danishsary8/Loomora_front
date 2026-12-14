import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ClockInput } from './ClockInput'

function Harness({ initial = '' }: { initial?: string }) {
  const [draft, setDraft] = useState<string>()
  return (
    <ClockInput
      label="Reminder time"
      format="12h"
      wallTime={initial}
      draft={draft}
      onChange={setDraft}
    />
  )
}

describe('ClockInput hint', () => {
  afterEach(() => vi.unstubAllGlobals())

  function stubPointer(coarse: boolean) {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: coarse && query === '(pointer: coarse)',
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  }

  it('offers typing where a keyboard can type', () => {
    stubPointer(false)
    render(<Harness />)
    expect(screen.getByText('Tap to choose a time, or type one.')).toBeInTheDocument()
  })

  it('does not promise typing on touch screens, where the field opens no keyboard', () => {
    stubPointer(true)
    render(<Harness />)
    expect(screen.getByText('Tap to choose a time.')).toBeInTheDocument()
    expect(screen.queryByText(/or type one/)).not.toBeInTheDocument()
  })
})

describe('ClockInput time picker', () => {
  it('opens from the clock button and applies a preset on Done', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.click(screen.getByRole('button', { name: 'Choose Reminder time' }))
    const dialog = screen.getByRole('dialog', { name: 'Reminder time' })
    await user.click(within(dialog).getByRole('button', { name: '4 PM' }))
    expect(within(dialog).getByRole('button', { name: '4 PM' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Done' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Reminder time')).toHaveValue('4:00 PM')
  })

  it('starts from the current time and changes each wheel with the keyboard', async () => {
    const user = userEvent.setup()
    render(<Harness initial="09:30" />)

    await user.click(screen.getByLabelText('Reminder time'))
    const hour = screen.getByRole('spinbutton', { name: 'Hour' })
    expect(hour).toHaveAttribute('aria-valuetext', '9')
    expect(hour).toHaveFocus()

    fireEvent.keyDown(hour, { key: 'ArrowDown' })
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Minute' }), { key: 'End' })
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'AM or PM' }), { key: 'ArrowDown' })
    await user.click(screen.getByRole('button', { name: 'Done' }))

    expect(screen.getByLabelText('Reminder time')).toHaveValue('10:59 PM')
  })

  it('closes on Escape without changing the time', async () => {
    const user = userEvent.setup()
    render(<Harness initial="09:30" />)

    await user.click(screen.getByRole('button', { name: 'Choose Reminder time' }))
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Hour' }), { key: 'ArrowUp' })
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Reminder time')).toHaveValue('9:30 AM')
  })

  it('still accepts a typed time', () => {
    render(<Harness />)
    const field = screen.getByLabelText('Reminder time')
    fireEvent.change(field, { target: { value: '7:15 pm' } })
    fireEvent.blur(field)
    expect(field).toHaveValue('7:15 PM')
  })
})
