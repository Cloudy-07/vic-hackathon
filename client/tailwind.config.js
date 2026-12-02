/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        pine: {
          DEFAULT: '#0A5C36',
          50: '#EDF7F2',
          100: '#D4ECE0',
          200: '#A9D9C2',
          300: '#72BE9A',
          400: '#3D9F72',
          500: '#1B7D50',
          600: '#0A5C36',
          700: '#084B2C',
          800: '#063A22',
          900: '#042918',
        },
        blossom: {
          DEFAULT: '#FF69B4',
          50: '#FFF0F7',
          100: '#FFE0EF',
          200: '#FFC2E0',
          300: '#FF94C8',
          400: '#FF69B4',
          500: '#F04599',
          600: '#D1247A',
        },
        surface: '#f5f8f7',
      },
      fontFamily: {
        sans: ['"Be Vietnam Pro"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        card: '0 2px 12px -2px rgba(10, 92, 54, 0.06), 0 1px 3px rgba(10, 92, 54, 0.04)',
        'card-hover': '0 14px 32px -8px rgba(10, 92, 54, 0.14), 0 4px 10px -2px rgba(10, 92, 54, 0.06)',
        glow: '0 0 0 4px rgba(255, 105, 180, 0.22)',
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
