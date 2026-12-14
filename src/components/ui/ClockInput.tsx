import { forwardRef, useCallback, useImperativeHandle, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { formatWallTime, parseWallTime, type TimeFormat } from '@/lib/time/time'
import { Field } from './Field'
import { fieldClasses } from './fieldClasses'
import { ClockIcon } from './icons'
import { TimePicker } from './TimePicker'

interface ClockInputProps {
  label: string
  error?: string
  className?: string
  format: TimeFormat
  wallTime: string
  draft?: string
  onChange: (draft: string) => void
}

/**
 * A time field: tap it (or its clock button) to pick with the wheel picker, or type a time.
 * The visible value follows the app's 12 h / 24 h display setting.
 */
export const ClockInput = forwardRef<HTMLInputElement, ClockInputProps>(function ClockInput(
  { label, error, className, format, wallTime, draft, onChange },
  ref,
) {
  const { t, i18n } = useTranslation()
  const [picking, setPicking] = useState(false)
  // inputMode "none" keeps the on-screen keyboard away, so touch screens can only tap.
  const touch = useMediaQuery('(pointer: coarse)')
  const inputRef = useRef<HTMLInputElement>(null)
  const fieldRef = useRef<HTMLDivElement>(null)
  useImperativeHandle(ref, () => inputRef.current as HTMLInputElement)

  const display = (time: string) => formatWallTime(time, format, i18n.language)
  const current = draft === undefined ? wallTime || null : parseWallTime(draft)
  const close = useCallback(() => setPicking(false), [])

  return (
    <Field
      label={label}
      error={error}
      className={className}
      hint={t(touch ? 'common.clockInputHintTouch' : 'common.clockInputHint')}
    >
      {(field) => (
        <div ref={fieldRef} className="relative">
          <input
            ref={inputRef}
            {...field}
            type="text"
            inputMode="none"
            autoComplete="off"
            maxLength={12}
            placeholder={t('timePicker.placeholder')}
            value={draft ?? (wallTime ? display(wallTime) : '')}
            onClick={() => setPicking(true)}
            onChange={(event) => onChange(event.target.value)}
            onBlur={() => {
              if (draft === undefined) return
              const parsed = parseWallTime(draft)
              if (parsed && display(parsed) !== draft) onChange(display(parsed))
            }}
            className={cn('min-h-touch cursor-pointer pr-12 tabular-nums', fieldClasses(error))}
          />
          <button
            type="button"
            aria-label={t('timePicker.open', { field: label })}
            aria-haspopup="dialog"
            aria-expanded={picking}
            onClick={() => setPicking(true)}
            className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-sm text-primary hover:bg-primary-soft/60"
          >
            <ClockIcon className="size-5" />
          </button>
          <TimePicker
            open={picking}
            title={label}
            value={current}
            anchorRef={fieldRef}
            onClose={close}
            onDone={(time) => {
              onChange(display(time))
              close()
            }}
          />
        </div>
      )}
    </Field>
  )
})
