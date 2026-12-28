/** Cores do tema com suporte a transparência (ex.: bg-accent/10). */
const token = (name) => `color-mix(in srgb, var(--color-${name}) calc(<alpha-value> * 100%), transparent)`

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ground: token('surface'),
        panel: token('background'),
        raised: token('raised'),
        line: token('border'),
        ink: token('text'),
        soft: token('muted'),
        accent: token('primary'),
        'on-accent': token('on-primary'),
        'accent-ink': token('accent-ink'),
        good: token('success'),
        'on-good': token('on-success'),
        bad: token('danger'),
        'on-bad': token('on-danger'),
        warn: token('warning'),
      },
      fontFamily: {
        display: 'var(--font-display)',
        sans: 'var(--font-body)',
      },
    },
  },
  plugins: [],
}
