/** Most intentions a day can hold (API `PUT /days/{date}/intentions`). */
export const MAX_INTENTIONS_PER_DAY = 5

/**
 * A day's intentions travel inside the app as one text, one intention per line. Guest storage
 * keeps that text as it is; the account API gets the list.
 */
export function intentionItems(text: string | null | undefined): string[] {
  return text ? text.split('\n') : []
}

/** Joins a list back into the day's text, or null when it is empty. */
export function intentionText(items: readonly string[]): string | null {
  return items.length > 0 ? items.join('\n') : null
}

/** Trims every intention and drops blank ones: the form the API stores. */
export function normalizeIntentions(text: string): string | null {
  return intentionText(
    intentionItems(text)
      .map((item) => item.trim())
      .filter((item) => item !== ''),
  )
}
