import {
  useId,
  useLayoutEffect,
  useRef,
  type ComponentType,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  type SVGProps,
} from 'react'
import { SendIcon } from '@/components/ui/icons'
import { cn } from '@/lib/cn'

type Icon = ComponentType<SVGProps<SVGSVGElement>>

/** The helper's small round avatar beside its messages. */
export function HelperAvatar({ Icon, className }: { Icon: Icon; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft text-primary',
        className,
      )}
    >
      <Icon className="size-[18px]" />
    </span>
  )
}

/** A message from the user (right) or from a helper (left, with its avatar). */
export function ChatBubble({
  fromUser,
  speaker,
  Icon,
  children,
}: {
  fromUser: boolean
  /** Screen-reader name of who is speaking. */
  speaker: string
  Icon: Icon
  children: ReactNode
}) {
  return (
    <li className={cn('flex min-w-0 gap-2', fromUser ? 'justify-end' : 'items-start')}>
      <p className="sr-only">{speaker}</p>
      {!fromUser && <HelperAvatar Icon={Icon} className="mt-0.5" />}
      <div
        className={cn(
          'min-w-0 max-w-[85%] rounded-[18px] px-3.5 py-2.5 text-[0.9375rem] leading-relaxed [overflow-wrap:anywhere]',
          fromUser
            ? 'whitespace-pre-line rounded-br-md bg-primary text-white'
            : 'flex flex-1 flex-col gap-2.5 rounded-tl-md bg-subtle text-ink',
        )}
      >
        {children}
      </div>
    </li>
  )
}

/** Tappable suggestion pills, e.g. topics or starter questions. */
export function PromptChips({
  label,
  prompts,
  onPick,
  disabled = false,
}: {
  label: string
  prompts: { id: string; text: string }[]
  onPick: (id: string, text: string) => void
  disabled?: boolean
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {prompts.map(({ id, text }) => (
        <button
          key={id}
          type="button"
          disabled={disabled}
          onClick={() => onPick(id, text)}
          className="min-h-touch rounded-full border-control border-border-control bg-paper px-3.5 text-left text-sm font-semibold text-ink transition-colors duration-fast ease-elemental hover:border-primary hover:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-60"
        >
          {text}
        </button>
      ))}
    </div>
  )
}

interface ChatComposerProps {
  label: string
  placeholder: string
  sendLabel: string
  value: string
  onChange: (value: string) => void
  onSend: () => void
  canSend: boolean
  maxLength?: number
  disabled?: boolean
}

const MAX_COMPOSER_HEIGHT = 128

/** The message box pinned to the bottom of the panel. Enter sends; Shift+Enter adds a line. */
export function ChatComposer({
  label,
  placeholder,
  sendLabel,
  value,
  onChange,
  onSend,
  canSend,
  maxLength,
  disabled = false,
}: ChatComposerProps) {
  const id = useId()
  const ref = useRef<HTMLTextAreaElement>(null)

  // Grow with the text up to a few lines.
  useLayoutEffect(() => {
    const box = ref.current
    if (!box) return
    box.style.height = 'auto'
    box.style.height = `${Math.min(box.scrollHeight, MAX_COMPOSER_HEIGHT)}px`
  }, [value])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (canSend) onSend()
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      if (canSend) onSend()
    }
  }

  return (
    <form
      onSubmit={submit}
      className="flex items-end gap-2 rounded-[24px] border-control border-border-control bg-paper p-1.5 pl-4 shadow-soft-sm transition-[border-color,box-shadow] duration-fast ease-elemental focus-within:border-primary focus-within:shadow-soft-md"
    >
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <textarea
        ref={ref}
        id={id}
        rows={1}
        value={value}
        maxLength={maxLength}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        className="min-h-[44px] flex-1 resize-none self-center bg-transparent py-2.5 text-base leading-6 text-ink outline-none placeholder:text-muted disabled:cursor-not-allowed"
      />
      <button
        type="submit"
        aria-label={sendLabel}
        disabled={!canSend}
        className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-white transition-[background-color,transform] duration-fast ease-elemental enabled:hover:bg-primary-pressed enabled:active:scale-95 disabled:bg-border-subtle disabled:text-muted motion-reduce:enabled:active:scale-100"
      >
        <SendIcon className="size-5" />
      </button>
    </form>
  )
}
