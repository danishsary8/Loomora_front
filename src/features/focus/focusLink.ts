type FocusLinkKind = 'todo' | 'schedule'

const LINK_PATTERN = /^(todo|schedule):[A-Za-z0-9-]{1,64}$/

/** `/focus?link=todo:<id>` opens Focus with that to-do or schedule block already chosen. */
export function focusLinkPath(kind: FocusLinkKind, id: string): string {
  return `/focus?${new URLSearchParams({ link: `${kind}:${id}` })}`
}

/** The `link` query value, or '' when it is missing or not a well-formed link. */
export function parseFocusLink(value: string | null): string {
  return value && LINK_PATTERN.test(value) ? value : ''
}
