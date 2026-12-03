const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const scale = (name) => Object.fromEntries(
  [50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map((shade) => [shade, token(`${name}-${shade}`)])
);

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: scale('primary'),
        accent: scale('accent'),
        canvas: token('canvas'),
        surface: token('surface'),
        subtle: token('subtle'),
        stroke: token('stroke'),
        'stroke-strong': token('stroke-strong'),
        ink: token('ink'),
        secondary: token('secondary'),
        muted: token('muted'),
        'inverse-secondary': token('inverse-secondary'),
        'inverse-muted': token('disabled'),
        success: { DEFAULT: token('success'), ink: token('success-ink'), soft: token('success-soft') },
        warning: { DEFAULT: token('warning'), ink: token('warning-ink'), soft: token('warning-soft') },
        error: { DEFAULT: token('error'), ink: token('error-ink'), soft: token('error-soft') },
        info: { DEFAULT: token('info'), ink: token('info-ink'), soft: token('info-soft') },
      },
      fontFamily: {
        sans: ['"Be Vietnam Pro"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        'card-hover': 'var(--shadow-card-hover)',
      },
      animation: {
        'pulse-soft': 'pulseSoft 2.2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        float: 'float 4s ease-in-out infinite',
      },
      keyframes: {
        pulseSoft: {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.85', transform: 'scale(1.03)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-4px)' },
        },
      },
    },
  },
  plugins: [],
};
