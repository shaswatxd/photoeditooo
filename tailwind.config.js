/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans"', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'Helvetica', 'Arial', 'sans-serif'],
      },
      colors: {
        pea: {
          darkest: 'rgb(var(--color-surface-canvas) / <alpha-value>)',
          darker: 'rgb(var(--color-surface-subtle) / <alpha-value>)',
          dark: 'rgb(var(--color-surface-base) / <alpha-value>)',
          panel: 'rgb(var(--color-surface-panel) / <alpha-value>)',
          hover: 'rgb(var(--color-surface-hover) / <alpha-value>)',
          border: 'rgb(var(--color-border-default) / <alpha-value>)',
          active: 'rgb(var(--color-surface-active) / <alpha-value>)',
          text: 'rgb(var(--color-text-secondary) / <alpha-value>)',
          muted: 'rgb(var(--color-text-muted) / <alpha-value>)',
          bright: 'rgb(var(--color-text-primary) / <alpha-value>)',
          accent: 'rgb(var(--color-accent) / <alpha-value>)',
          accentHover: 'rgb(var(--color-accent-hover) / <alpha-value>)',
          danger: 'rgb(var(--color-danger) / <alpha-value>)',
          success: 'rgb(var(--color-success) / <alpha-value>)',
        },
      },
      fontSize: {
        'ui-xs': ['11px', { lineHeight: '16px' }],
        'ui-sm': ['12px', { lineHeight: '16px' }],
        'ui-base': ['13px', { lineHeight: '18px' }],
        'ui-md': ['14px', { lineHeight: '20px' }],
        'ui-lg': ['16px', { lineHeight: '24px' }],
      },
      borderRadius: {
        xs: 'var(--radius-xs)',
        sm: 'var(--radius-sm)',
        md: 'var(--radius-md)',
      },
      boxShadow: {
        popover: 'var(--shadow-popover)',
        modal: 'var(--shadow-modal)',
      },
      zIndex: {
        dropdown: 'var(--z-dropdown)',
        submenu: 'var(--z-submenu)',
        modal: 'var(--z-modal)',
        context: 'var(--z-context)',
        toast: 'var(--z-toast)',
      },
    },
  },
  plugins: [],
};
