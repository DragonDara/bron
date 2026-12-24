import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Match the automatic JSX runtime of the apps that compile this package.
  esbuild: { jsx: 'automatic' },
})
