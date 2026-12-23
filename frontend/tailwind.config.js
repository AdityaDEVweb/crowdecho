/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        void: '#040711',
        navy: {
          950: '#060b18',
          900: '#0a1224',
          850: '#0e172f',
          800: '#131f3d',
          700: '#1c2c52',
        },
        electric: {
          blue: '#3b82f6',
          cyan: '#22d3ee',
          teal: '#06b6d4',
          glow: '#0ea5e9',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 24px rgba(34, 211, 238, 0.16)',
        'glow-amber': '0 0 28px rgba(245, 158, 11, 0.22)',
        glass: '0 8px 32px rgba(2, 6, 23, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
      },
    },
  },
  plugins: [],
}
