import type { Config } from 'tailwindcss';
export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: { extend: { colors: { ink: '#0B1B3A', mist: '#EEF2F7', slate2: '#5A6B85', sodium: '#FFC247' }, fontFamily: { sans: ['"Avenir Next"', '"Segoe UI Variable Text"', '"Segoe UI"', 'system-ui', 'sans-serif'] } } },
  plugins: [],
} satisfies Config;
