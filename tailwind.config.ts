import type { Config } from 'tailwindcss';

export default {
  darkMode: 'class',
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Ops Deck dark palette — kept neutral/utilitarian, this is an ops tool not a marketing surface.
        bg: {
          base: '#0b0d10',
          panel: '#13161b',
          elevated: '#1a1e25',
          border: '#262b33',
        },
        fg: {
          base: '#e6e8eb',
          muted: '#9aa3ad',
          subtle: '#6b7280',
        },
        accent: {
          DEFAULT: '#4f9eff',
          subtle: '#1f2937',
        },
        status: {
          ok: '#22c55e',
          warn: '#f59e0b',
          err: '#ef4444',
        },
      },
      fontFamily: {
        mono: [
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
    },
  },
  plugins: [],
} satisfies Config;
