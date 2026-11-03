/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        pea: {
          darkest: '#0e0f12',
          darker: '#14161b',
          dark: '#1a1d24',
          panel: '#20232c',
          hover: '#2b2f3b',
          border: '#2d313d',
          active: '#393f4e',
          text: '#9ca3af',
          bright: '#f3f4f6',
          accent: '#6366f1',
          accentHover: '#4f46e5',
        },
        brand: {
          primary: '#6366f1',
          secondary: '#ec4899',
          cyan: '#06b6d4',
          purple: '#8b5cf6',
        }
      },
      boxShadow: {
        'brand': '0 0 20px -5px rgba(99, 102, 241, 0.35)',
        'panel': '0 4px 20px -2px rgba(0, 0, 0, 0.45)',
      }
    },
  },
  plugins: [],
}
