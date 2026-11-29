import { useId, type ButtonHTMLAttributes, type ComponentType, type ReactNode } from 'react'
import { ChevronRightIcon } from '@/components/ui/icons'
import { cn } from '@/lib/cn'

interface SettingsGroupProps {
  title: string
  children: ReactNode
}

/** A titled list of settings rows on one paper surface, divided by hairlines. */
export function SettingsGroup({ title, children }: SettingsGroupProps) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="px-1 text-xs font-semibold uppercase tracking-wider text-muted">
        {title}
      </h2>
      <ul className="divide-y divide-border-subtle overflow-hidden rounded-lg border-hairline border-border-subtle bg-paper shadow-soft-sm">
        {children}
      </ul>
    </section>
  )
}

interface SettingsRowProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  label: string
  /** Extra line under the label, read as the row's description. */
  description?: string
  tone?: 'default' | 'danger'
  /** Leading outline icon (concept v3 settings rows). */
  Icon?: ComponentType<{ className?: string }>
  trailing?: ReactNode
}

/** One full-width row that opens a sheet or runs an action. */
export function SettingsRow({
  label,
  description,
  tone = 'default',
  Icon,
  trailing,
  className,
  ...rest
}: SettingsRowProps) {
  const descriptionId = useId()
  return (
    <li>
      <button
        type="button"
        aria-describedby={description ? descriptionId : undefined}
        className={cn(
          'flex min-h-[52px] w-full items-center gap-3 px-4 py-3 text-left',
          'transition-colors duration-fast ease-elemental enabled:hover:bg-subtle/80 enabled:active:bg-subtle',
          'focus-visible:outline-offset-[-3px] disabled:cursor-not-allowed disabled:opacity-50',
          className,
        )}
        {...rest}
      >
        {Icon && (
          <span
            className={cn(
              'grid size-9 shrink-0 place-items-center rounded-md',
              tone === 'danger' ? 'bg-danger/10 text-danger' : 'bg-primary-soft text-primary',
            )}
          >
            <Icon className="h-icon-md w-icon-md" />
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span
            className={cn(
              'font-semibold [overflow-wrap:anywhere]',
              tone === 'danger' ? 'text-danger' : 'text-ink',
            )}
          >
            {label}
          </span>
          {description && (
            <span
              id={descriptionId}
              aria-hidden="true"
              className="text-sm text-muted [overflow-wrap:anywhere]"
            >
              {description}
            </span>
          )}
        </span>
        {trailing === undefined ? (
          <ChevronRightIcon className="h-icon-sm w-icon-sm shrink-0 text-muted" />
        ) : (
          trailing
        )}
      </button>
    </li>
  )
}
