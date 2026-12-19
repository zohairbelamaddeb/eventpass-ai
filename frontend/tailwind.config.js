/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: '#0F1535', 800: '#171E4A', 700: '#222B63', 600: '#3A4380' },
        brand: { 50: '#EEF0FF', 100: '#E0E4FF', 200: '#C7CCFF', 500: '#4F46E5', 600: '#4338CA', 700: '#3730A3' },
        coral: { 50: '#FFF1EC', 100: '#FFE0D4', 500: '#FF6B3D', 600: '#EE5428', 700: '#C9421C' },
        canvas: '#F6F7FB',
        line: '#E7E9F2',
        muted: '#6B7194',
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(15,21,53,.04), 0 4px 16px -6px rgba(15,21,53,.08)',
        pop: '0 12px 40px -12px rgba(15,21,53,.28)',
      },
      keyframes: {
        'toast-in': { from: { opacity: 0, transform: 'translateY(8px) scale(.98)' }, to: { opacity: 1, transform: 'none' } },
        'sheet-in': { from: { transform: 'translateX(-100%)' }, to: { transform: 'none' } },
        'result-pop': { '0%': { transform: 'scale(.92)', opacity: 0 }, '100%': { transform: 'scale(1)', opacity: 1 } },
      },
      animation: {
        'toast-in': 'toast-in .2s ease-out',
        'sheet-in': 'sheet-in .22s ease-out',
        'result-pop': 'result-pop .22s ease-out',
      },
    },
  },
  plugins: [],
};
