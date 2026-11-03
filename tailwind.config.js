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
          darkest: '#181818',
          darker: '#202020',
          dark: '#282828',
          panel: '#303030',
          hover: '#3c3c3c',
          border: '#3f3f3f',
          active: '#484848',
          text: '#cccccc',
          bright: '#ffffff',
          accent: '#1e88e5',
          accentHover: '#1976d2',
        }
      }
    },
  },
  plugins: [],
}
