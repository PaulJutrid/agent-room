import type { Config } from 'tailwindcss';

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        // "Graphite + lake blue": semantic tokens backed by CSS variables in dark-theme.css.
        ink: {
          DEFAULT: 'rgb(var(--ar-ink) / <alpha-value>)',
          muted: 'rgb(var(--ar-ink-muted) / <alpha-value>)',
          soft: 'rgb(var(--ar-ink-soft) / <alpha-value>)',
          faint: 'rgb(var(--ar-ink-faint) / <alpha-value>)',
        },
        surface: {
          DEFAULT: 'rgb(var(--ar-surface) / <alpha-value>)',
          soft: 'rgb(var(--ar-surface-soft) / <alpha-value>)',
          softer: 'rgb(var(--ar-surface-softer) / <alpha-value>)',
          sunken: 'rgb(var(--ar-surface-sunken) / <alpha-value>)',
        },
        border: {
          DEFAULT: 'rgb(var(--ar-border) / <alpha-value>)',
          faint: 'rgb(var(--ar-border-faint) / <alpha-value>)',
        },
        paper: {
          DEFAULT: 'rgb(var(--ar-paper) / <alpha-value>)',
          2: 'rgb(var(--ar-paper-2) / <alpha-value>)',
          3: 'rgb(var(--ar-paper-3) / <alpha-value>)',
        },
        line: {
          DEFAULT: 'rgb(var(--ar-line) / <alpha-value>)',
          strong: 'rgb(var(--ar-line-strong) / <alpha-value>)',
        },
        // Primary actions (white text passes WCAG AA).
        strong: {
          DEFAULT: 'rgb(var(--ar-strong) / <alpha-value>)',
          2: 'rgb(var(--ar-strong-2) / <alpha-value>)',
        },
        // Mentions and live state share the primary hue instead of a second colour.
        signal: {
          DEFAULT: 'rgb(var(--ar-signal) / <alpha-value>)',
          text: 'rgb(var(--ar-signal-text) / <alpha-value>)',
          bg: 'rgb(var(--ar-signal-bg) / <alpha-value>)',
        },
        accent: {
          DEFAULT: 'rgb(var(--ar-accent) / <alpha-value>)',
          tint: 'rgb(var(--ar-accent-tint) / <alpha-value>)',
          'tint-border': 'rgb(var(--ar-accent-tint-border) / <alpha-value>)',
          deep: 'rgb(var(--ar-accent-deep) / <alpha-value>)',
        },
      },
      letterSpacing: {
        tight: '-0.011em',
      },
      boxShadow: {
        card: 'var(--ar-shadow-card)',
      },
    },
  },
  plugins: [],
} satisfies Config;
