const FOCUSABLE = 'input:not([disabled]), button:not([disabled]), a[href]'

function firstFocusable(element: Element | null | undefined): HTMLElement | null {
  return element?.querySelector<HTMLElement>(FOCUSABLE) ?? null
}

/**
 * Call before a list row goes away, so focus does not fall to <body> (WCAG 2.4.3).
 * Focus moves to the next row, else the one before, else the row that holds the list,
 * else the page's main region.
 */
export function focusNeighbourRow(trigger: HTMLElement) {
  const row = trigger.closest('li')
  const target =
    firstFocusable(row?.nextElementSibling) ??
    firstFocusable(row?.previousElementSibling) ??
    firstFocusable(row?.parentElement?.closest('li')) ??
    document.getElementById('main')
  target?.focus()
}
