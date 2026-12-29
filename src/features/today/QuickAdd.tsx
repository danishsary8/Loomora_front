import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Input } from '@/components/ui'
import type { LocalDate } from '@/features/todos/types'
import { parseQuickAdd, type QuickAddDraft } from './quickAdd'
import { usePlanDetails } from './usePlanDetails'

interface QuickAddProps {
  today: LocalDate
  /** The typed line. The host clears it once the sheet saves, so a cancelled sheet keeps it. */
  text: string
  onTextChange: (text: string) => void
  /** Opens the matching sheet, filled in; the user still confirms there. */
  onDraft: (draft: QuickAddDraft) => void
}

/** One line ("Gym 6pm Mon-Fri") that opens a filled-in to-do or schedule sheet. */
export function QuickAdd({ today, text, onTextChange, onDraft }: QuickAddProps) {
  const { t } = useTranslation()
  const planDetails = usePlanDetails()
  const previewId = useId()
  const [error, setError] = useState<string>()
  const draft = parseQuickAdd(text, today)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!draft) {
      setError(t('quickAdd.needsTitle'))
      return
    }
    onDraft(draft)
  }

  return (
    <div className="today-quick-add group flex min-w-0 flex-col gap-1.5 rounded-lg p-4 sm:p-5">
      <form onSubmit={submit} className="flex items-end gap-2" noValidate>
        <Input
          label={t('quickAdd.label')}
          placeholder={t('quickAdd.placeholder')}
          className="min-w-0 flex-1"
          value={text}
          enterKeyHint="go"
          autoComplete="off"
          aria-describedby={previewId}
          aria-invalid={error ? true : undefined}
          onChange={(event) => {
            onTextChange(event.target.value)
            setError(undefined)
          }}
        />
        <Button type="submit">{t('quickAdd.submit')}</Button>
      </form>
      <p
        id={previewId}
        aria-live="polite"
        className={
          error
            ? 'text-sm font-semibold text-danger'
            : draft
              ? 'break-words text-sm text-muted'
              : 'sr-only text-sm text-muted group-focus-within:not-sr-only'
        }
      >
        {error ??
          (draft
            ? [
                t(draft.kind === 'schedule' ? 'quickAdd.asSchedule' : 'quickAdd.asTodo', {
                  title: draft.title,
                }),
                ...planDetails(draft),
              ].join(' · ')
            : t('quickAdd.hint'))}
      </p>
    </div>
  )
}
