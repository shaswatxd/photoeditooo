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
          darkest: '#101114',
          darker: '#16171b',
          dark: '#1c1d22',
          panel: '#22232a',
          hover: '#2b2d35',
          border: '#2f313a',
          active: '#383a45',
          text: '#9ba0ab',
          bright: '#f3f4f6',
          accent: '#3b82f6',
          accentHover: '#2563eb',
        },
      },
    },
  },
  plugins: [],
}
