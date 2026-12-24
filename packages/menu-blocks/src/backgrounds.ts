/**
 * Page background patterns. `value` is what layout snapshots store (shared
 * with Biztro), so it must not be renamed.
 */
export const MENU_BACKGROUND_PATTERNS = [
  { value: 'noise.svg', label: 'Texture', url: new URL('./assets/backgrounds/noise.svg', import.meta.url).href },
  { value: 'topography.svg', label: 'Terrain', url: new URL('./assets/backgrounds/topography.svg', import.meta.url).href },
  { value: 'food.svg', label: 'Snacks', url: new URL('./assets/backgrounds/food.svg', import.meta.url).href },
  { value: 'clouds.svg', label: 'Clouds', url: new URL('./assets/backgrounds/clouds.svg', import.meta.url).href },
  { value: 'leaf.svg', label: 'Leaves', url: new URL('./assets/backgrounds/leaf.svg', import.meta.url).href },
]

export function menuPatternUrl(value: unknown): string | undefined {
  return MENU_BACKGROUND_PATTERNS.find((pattern) => pattern.value === value)?.url
}
