import type { ComponentType, SVGProps } from 'react'
import { FocusIcon, InsightsIcon, NotesIcon, TodayIcon, WeekIcon } from '@/components/ui/icons'

export interface NavItem {
  to: string
  labelKey: 'nav.today' | 'nav.week' | 'nav.focus' | 'nav.insights' | 'nav.notes'
  Icon: ComponentType<SVGProps<SVGSVGElement>>
}

// Use the same primary destinations on desktop and mobile.
export const NAV_ITEMS: NavItem[] = [
  { to: '/today', labelKey: 'nav.today', Icon: TodayIcon },
  { to: '/week', labelKey: 'nav.week', Icon: WeekIcon },
  { to: '/focus', labelKey: 'nav.focus', Icon: FocusIcon },
  { to: '/insights', labelKey: 'nav.insights', Icon: InsightsIcon },
  { to: '/notes', labelKey: 'nav.notes', Icon: NotesIcon },
]
