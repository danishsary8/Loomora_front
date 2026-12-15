import { cn } from '@/lib/cn'

interface ChoiceRowProps<T extends string | number> {
  label: string
  options: readonly { value: T; label: string }[]
  value: T | null
  disabled?: boolean
  /** A second tap on the picked option clears it (`null`). */
  onChange: (value: T | null) => void
}

/** One-of choice that can be left empty: a row of pressed/unpressed buttons. */
export function ChoiceRow<T extends string | number>({
  label,
  options,
  value,
  disabled = false,
  onChange,
}: ChoiceRowProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            disabled={disabled}
            onClick={() => onChange(selected ? null : option.value)}
            className={cn(
              'min-h-touch min-w-touch flex-[1_0_auto] whitespace-nowrap rounded-md border-control px-1.5 text-[0.8125rem] font-semibold sm:text-sm',
              'transition-[background-color,border-color,color,transform] duration-fast ease-elemental active:scale-95 motion-reduce:active:scale-100 disabled:opacity-40 disabled:active:scale-100',
              'focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-primary',
              selected
                ? 'border-primary bg-primary text-white'
                : 'border-border-control bg-paper text-ink hover:bg-subtle',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
