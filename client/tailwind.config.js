/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class', // Important: use class strategy
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      animation: {
        'spin-slow': 'spin 3s linear infinite',
      },
      // colors: {
      //   bg: {
      //       0: '#0A0A0F',
      //       1: '#0F111A',
      //       2: '#151826',
      //   },
      //   glass: 'rgba(255,255,255,0.06)',
      //   stroke: 'rgba(255,255,255,0.08)',
      //   accent: '#7C5CFF',
      //   accent2: '#00D4FF',
      // },
      // boxShadow: {
      //   soft: '0 10px 30px rgba(0,0,0,0.35)',
      //   glow: '0 0 40px rgba(124,92,255,0.35)',
      // },
      // backdropBlur: {
      //   xs: '2px',
      // }
    },
  },
  plugins: [],
}

