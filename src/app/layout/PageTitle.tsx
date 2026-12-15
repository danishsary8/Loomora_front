import type { ParseKeys } from 'i18next'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useMatches } from 'react-router-dom'

/** The translation key a route names itself by, set on the route as `handle: { title }`. */
export interface TitleHandle {
  title: ParseKeys
}

function hasTitle(handle: unknown): handle is TitleHandle {
  return typeof handle === 'object' && handle !== null && 'title' in handle
}

/** Names the browser tab after the deepest titled route, e.g. "Today · Loomora" (WCAG 2.4.2). */
export function PageTitle() {
  const { t } = useTranslation()
  const key = useMatches()
    .map(({ handle }) => (hasTitle(handle) ? handle.title : null))
    .filter((title) => title !== null)
    .at(-1)
  const appName = t('common.appName')
  const page = key ? t(key) : null

  useEffect(() => {
    document.title = page ? t('common.pageTitle', { page, app: appName }) : appName
  }, [page, appName, t])

  return null
}
