/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0F172A',
        muted: '#475569',
        subtle: '#94A3B8',
        sidebar: '#F9FAFB',
        borderline: '#E5E7EB',
        emeraldok: '#16A34A',
      },
      fontFamily: {
        sans: [
          'system-ui',
          '-apple-system',
          '"PingFang SC"',
          '"Microsoft YaHei"',
          '"Segoe UI"',
          'sans-serif',
        ],
        mono: [
          '"Cascadia Code"',
          '"Consolas"',
          '"SFMono-Regular"',
          'Menlo',
          'monospace',
        ],
      },
    },
  },
  plugins: [],
};
