import type { Config } from 'tailwindcss'
import {
  borderWidth,
  colors,
  elevation,
  fontFamily,
  iconSize,
  motion,
  radius,
} from './src/styles/tokens'

function themed(name: string, fallback: string) {
  const rgb = fallback
    .slice(1)
    .match(/../g)
    ?.map((hex) => parseInt(hex, 16))
    .join(' ')
  return 'rgb(var(--' + name + ', ' + rgb + ') / <alpha-value>)'
}
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        cream: themed('cream', colors.cream),
        canvas: themed('cream', colors.cream),
        paper: themed('paper', colors.paper),
        subtle: themed('subtle', colors.subtle),
        ink: themed('ink', colors.ink),
        muted: themed('muted', colors.muted),
        primary: themed('primary', colors.primary),
        'primary-light': colors.primaryLight,
        'primary-pressed': themed('primaryPressed', colors.primaryPressed),
        'primary-soft': themed('primarySoft', colors.primarySoft),
        accent: colors.accent,
        'border-subtle': themed('borderSubtle', colors.borderSubtle),
        'border-control': themed('borderControl', colors.borderControl),
        success: colors.success,
        warning: colors.warning,
        'warning-surface': colors.warningSurface,
        danger: colors.danger,
        category: colors.category,
        'category-accent': colors.categoryAccent,
        priority: colors.priority,
      },
      borderWidth: {
        hairline: borderWidth.hairline,
        control: borderWidth.control,
      },
      borderRadius: {
        sm: radius.sm,
        md: radius.md,
        lg: radius.lg,
      },
      boxShadow: {
        'soft-sm': elevation.sm,
        'soft-md': elevation.md,
        'soft-sheet': elevation.sheet,
        fab: elevation.fab,
      },
      transitionDuration: {
        fast: motion.duration.fast,
        base: motion.duration.base,
        slow: motion.duration.slow,
      },
      transitionTimingFunction: {
        elemental: motion.easing.standard,
      },
      fontFamily: {
        heading: [...fontFamily.heading],
        body: [...fontFamily.body],
      },
      minHeight: {
        touch: '44px',
      },
      minWidth: {
        touch: '44px',
      },
      width: {
        'icon-sm': iconSize.sm,
        'icon-md': iconSize.md,
        'icon-lg': iconSize.lg,
        'icon-xl': iconSize.xl,
      },
      height: {
        'icon-sm': iconSize.sm,
        'icon-md': iconSize.md,
        'icon-lg': iconSize.lg,
        'icon-xl': iconSize.xl,
      },
    },
  },
  plugins: [],
} satisfies Config
