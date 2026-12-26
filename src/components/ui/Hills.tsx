import { useId } from 'react'
import { useNow } from '@/lib/useNow'
import { resolveScene, useScene, type Scene } from './landscape'
import { cn } from '@/lib/cn'
import { colors } from '@/styles/tokens'

interface HillsProps {
  /** `light` sits on a pastel sky (Profile, empty states); `forest` on the deep-green brand panel. */
  variant?: 'light' | 'forest'
  /** Colour of the nearest hill, so the scene melts into the surface below it. */
  ground?: string
  scene?: Scene
  className?: string
}

const skies = {
  dawn: ['#F5CBC0', '#FFEDD0', '#E78A54'],
  day: ['#BDDEF4', '#E4F2E7', '#EDA660'],
  dusk: ['#ADACCF', '#FFCCA3', '#FF895B'],
  night: ['#162B40', '#476576', '#FFF3CA'],
}

const PALETTES = {
  light: { far: colors.primaryLight, farOpacity: 0.28, mid: colors.primary, midOpacity: 0.42 },
  forest: {
    far: colors.category.health,
    farOpacity: 0.22,
    mid: colors.primaryLight,
    midOpacity: 0.9,
  },
} as const

/** Signature motif from Concept v3: layered green hills under a low peach sun. Decorative only. */
export function Hills({ variant = 'light', ground = colors.paper, scene, className }: HillsProps) {
  const choice = useScene()
  const localTime = useNow()
  const phase = resolveScene(scene ?? choice, localTime.getHours())
  const [top, horizon, sun] = skies[phase]
  const id = useId()
  const night = phase === 'night'
  const palette = PALETTES[night ? 'forest' : variant]
  return (
    <svg
      viewBox="0 0 400 160"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
      className={cn('pointer-events-none block h-full w-full', className)}
    >
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor={top} />
          <stop offset="1" stopColor={horizon} />
        </linearGradient>
      </defs>
      <rect
        width="400"
        height="160"
        fill={`url(#${id})`}
        opacity={variant === 'forest' ? 0.17 : 1}
      />
      {night ? (
        <g fill={sun}>
          <path d="M326 49a22 22 0 1 0 14 29 19 19 0 0 1-14-29Z" />
          <circle cx="254" cy="56" r="1.8" />
          <circle cx="130" cy="44" r="1.4" />
          <circle cx="363" cy="68" r="1.6" />
          <path d="m210 50 1.5 5 5 1.5-5 1.5-1.5 5-1.5-5-5-1.5 5-1.5Z" />
        </g>
      ) : (
        <g fill={sun}>
          <circle cx="318" cy="70" r="35" opacity=".16" />
          <circle cx="318" cy="70" r="21" />
          <path
            d="M156 55q7-2 11 4 5-7 12-6m-43 11q5-2 8 2 4-5 8-4"
            stroke={colors.primary}
            strokeOpacity=".55"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      )}
      <path
        d="M0 100 Q90 52 200 92 T400 78 L400 160 L0 160 Z"
        fill={palette.far}
        opacity={palette.farOpacity}
      />
      <path
        d="M0 122 Q120 78 250 112 T400 100 L400 160 L0 160 Z"
        fill={palette.mid}
        opacity={palette.midOpacity}
      />
      <path d="M70 118 q6 -16 0 -26 q-8 12 0 26 Z" fill={colors.category.health} opacity="0.85" />
      <path d="M82 120 q10 -12 8 -24 q-12 8 -8 24 Z" fill={colors.category.health} opacity="0.6" />
      <path d="M0 140 Q160 116 300 136 T400 130 L400 160 L0 160 Z" fill={ground} />
    </svg>
  )
}
