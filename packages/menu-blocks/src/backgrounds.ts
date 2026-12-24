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

const PHOTO_NAMES: Array<[string, string]> = [
  ['bg-top-burger-1', 'Burger'],
  ['bg-bottom-burger-2', 'Burger 2'],
  ['bg-center-cafe-1', 'Café'],
  ['bg-center-cafe-2', 'Café 2'],
  ['bg-top-tomates-1', 'Fresh'],
  ['bg-top-salad-1', 'Fresh 2'],
  ['bg-top-fusion-1', 'Fusion'],
  ['bg-top-fusion-2', 'Fusion 2'],
  ['bg-top-ice-cream-1', 'Ice cream'],
  ['bg-top-ice-cream-2', 'Ice cream 2'],
  ['bg-center-ice-cream-3', 'Yogurt'],
  ['bg-center-pizza-1', 'Italian'],
  ['bg-top-mariscos-1', 'Seafood'],
  ['bg-top-mariscos-2', 'Seafood 2'],
  ['bg-center-molcajete-1', 'Mexican'],
  ['bg-center-parrilla-1', 'Grill'],
  ['bg-top-tacos-1', 'Pastor'],
  ['bg-center-pizza-2', 'Pizza'],
  ['bg-center-pizza-3', 'Pizza 2'],
  ['bg-center-sushi-1', 'Sushi'],
  ['bg-center-sushi-2', 'Sushi 2'],
  ['bg-top-tacos-2', 'Tacos'],
  ['bg-center-tacos-3', 'Tacos 2'],
  ['bg-top-bakery-1', 'Dessert'],
  ['bg-top-bakery-2', 'Dessert 2'],
  ['bg-top-breakfast-1', 'Pancakes'],
  ['bg-top-breakfast-2', 'Waffles'],
]

/** Biztro's page photos; the file name carries the crop position. */
export const MENU_BACKGROUND_PHOTOS = PHOTO_NAMES.map(([name, label]) => ({
  value: `${name}.jpg`,
  label,
  url: new URL(`./assets/backgrounds/photos/${name}.jpg`, import.meta.url).href,
  thumbnail: new URL(`./assets/backgrounds/thumbs/${name}.jpg`, import.meta.url).href,
  position: name.split('-')[1],
}))

export function menuPhoto(value: unknown) {
  return MENU_BACKGROUND_PHOTOS.find((photo) => photo.value === value)
}
