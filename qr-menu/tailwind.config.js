import preset from '@ury/ui/tailwind-preset'

export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
    '../packages/ui/src/**/*.{ts,tsx}',
    '../packages/menu-blocks/src/**/*.{ts,tsx}',
  ],
  presets: [preset],
  theme: {
    extend: {},
  },
  plugins: [],
}
