/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Background hierarchy — deep navy, not near-black
        void:    '#030810',
        base:    '#060E1E',
        surface: '#0A1628',
        card:    '#0F1E36',
        raised:  '#152440',

        // Borders
        'border-dim':    'rgba(255,255,255,0.04)',
        'border-subtle': 'rgba(255,255,255,0.08)',
        'border-soft':   'rgba(255,255,255,0.12)',
        'border-bright': 'rgba(255,255,255,0.20)',

        // Typography
        'fg-primary':   '#D2E4F6',
        'fg-secondary': '#5E7A98',
        'fg-muted':     '#32485E',

        // Signature amber — warm golden, NOT neon, NOT terracotta
        amber: {
          DEFAULT: '#C8801A',
          light:   '#E09030',
          dim:     'rgba(200,128,26,0.10)',
          border:  'rgba(200,128,26,0.22)',
          glow:    'rgba(200,128,26,0.35)',
        },

        // Signal colors
        green:  '#22C55E',
        red:    '#EF4444',
        blue:   '#60A5FA',
        purple: '#A78BFA',

        // Signal dim backgrounds
        'green-dim':  'rgba(34,197,94,0.08)',
        'red-dim':    'rgba(239,68,68,0.08)',
        'blue-dim':   'rgba(96,165,250,0.08)',
      },

      fontFamily: {
        // Syne: geometric, technical, distinctive — used only for headers
        display: ['"Syne"', 'sans-serif'],
        // DM Sans: warm, clean, highly readable — body text
        body:    ['"DM Sans"', 'sans-serif'],
        // JetBrains Mono: crisp, code/data readouts
        mono:    ['"JetBrains Mono"', 'monospace'],
      },

      fontSize: {
        '2xs': ['0.65rem', { lineHeight: '1rem' }],
        xs:    ['0.75rem', { lineHeight: '1.1rem' }],
        sm:    ['0.875rem', { lineHeight: '1.4rem' }],
      },

      letterSpacing: {
        label:  '0.08em',
        wide:   '0.12em',
      },

      boxShadow: {
        card:    '0 0 0 1px rgba(255,255,255,0.06), 0 4px 24px rgba(0,0,0,0.4)',
        amber:   '0 0 20px rgba(200,128,26,0.2), 0 0 60px rgba(200,128,26,0.06)',
        green:   '0 0 10px rgba(34,197,94,0.3)',
        inset:   'inset 0 1px 0 rgba(255,255,255,0.06)',
      },

      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4,0,0.6,1) infinite',
        'spin-slow':  'spin 8s linear infinite',
        'fade-in':    'fadeIn 0.4s ease-out both',
      },

      keyframes: {
        fadeIn: {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to:   { opacity: '1', transform: 'translateY(0)' },
        },
      },

      backgroundImage: {
        'dot-grid':    'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)',
        'amber-radial':'radial-gradient(ellipse 60% 40% at 50% -10%, rgba(200,128,26,0.12) 0%, transparent 70%)',
      },
      backgroundSize: {
        'grid': '28px 28px',
      },
    },
  },
  plugins: [],
}
