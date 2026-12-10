import type { Config } from 'tailwindcss';

export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0B1B3A',      // azul del blazer de María
        mist: '#EEF2F7',     // vidrio de las torres de Bogotá
        slate2: '#5A6B85',
        sodium: '#FFC247',   // resplandor cálido del letrero "Software D.T."
      },
      fontFamily: {
        sans: ['"Avenir Next"', '"Segoe UI Variable Text"', '"Segoe UI"', 'system-ui', '-apple-system', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        bar: '0 1px 0 rgba(255,255,255,.7) inset, 0 18px 40px -18px rgba(11,27,58,.45), 0 2px 6px rgba(11,27,58,.08)',
      },
      keyframes: { rise: { from: { opacity: '0', transform: 'translateY(6px)' }, to: { opacity: '1', transform: 'none' } }, dot: { '0%,80%,100%': { opacity: '.25' }, '40%': { opacity: '1' } } },
      animation: { rise: 'rise .22s ease-out', dot: 'dot 1.1s infinite' },
    },
  },
  plugins: [],
} satisfies Config;
