import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Toast } from '@/components/ui'
import type { LocalDate } from '@/features/todos/types'

const VISIBLE_MS = 5000

export interface SavedForLater {
  title: string
  date: LocalDate
}

interface SavedForLaterToastProps {
  saved: SavedForLater | null
  onDone: () => void
}

/** Today hides to-dos due on a later day, so say where a new one went. */
export function SavedForLaterToast({ saved, onDone }: SavedForLaterToastProps) {
  const { t, i18n } = useTranslation()
  useEffect(() => {
    if (!saved) return
    const timer = setTimeout(onDone, VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [saved, onDone])

  const day =
    saved &&
    new Intl.DateTimeFormat(i18n.language, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date(`${saved.date}T00:00:00`))
  return <Toast message={saved && t('today.savedForLater', { title: saved.title, day })} />
}
