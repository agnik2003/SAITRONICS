import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        // Brand Cherry Red & White System
        brand: {
          red: '#B5122A',
          'red-ruby': '#D21F3C',
          'red-deep': '#8F1024',
          'red-hover': '#8F1024',
          'red-tint': '#FFF1F2',
          'red-glow': 'rgba(181, 18, 42, 0.14)',
          'red-subtle': 'rgba(181, 18, 42, 0.08)',
        },
        // Primary Cherry Red scale
        primary: {
          50: '#FFF1F2',
          100: '#FFE4E8',
          200: '#FECDD6',
          300: '#FDA4B4',
          400: '#E8536A',
          500: '#D21F3C', // Secondary Ruby Red
          600: '#B5122A', // Primary Cherry Red
          700: '#8F1024', // Deep Cherry
          800: '#780E1E',
          900: '#640D1B',
          950: '#3B050D',
        },
        // Classy Neutrals & Surfaces
        surface: {
          white: '#FFFFFF',
          soft: '#F7F7F7',
          light: '#FAFAFA',
          muted: '#F1F1F1',
          border: '#E9E9E9',
          'border-subtle': '#EEEEEE',
        },
        // Typography Neutrals
        ink: {
          primary: '#252525',
          secondary: '#666666',
          muted: '#858585',
        },
      },
      fontFamily: {
        sans: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
        heading: ['Space Grotesk', 'Manrope', 'sans-serif'],
        mono: ['monospace'],
      },
      boxShadow: {
        'card-subtle': '0 1px 3px rgba(0, 0, 0, 0.04), 0 1px 2px rgba(0, 0, 0, 0.03)',
        'card-hover': '0 8px 24px rgba(181, 18, 42, 0.08), 0 2px 6px rgba(0, 0, 0, 0.04)',
        'cherry-glow': '0 4px 16px rgba(181, 18, 42, 0.18)',
      },
    },
  },
  plugins: [],
}

export default config
