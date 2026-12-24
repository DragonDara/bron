export type Palette = {
  surfaceColor: string
  brandColor: string
  accentColor: string
  textColor: string
  mutedColor: string
}

const PALETTE_KEYS: Array<keyof Palette> = [
  'surfaceColor',
  'brandColor',
  'accentColor',
  'textColor',
  'mutedColor',
]

/** Swaps light and dark roles, as Biztro's "invert" button does. */
export function invertPalette(
  value: Record<string, string>,
): Record<string, string> {
  return {
    ...value,
    surfaceColor: value.textColor,
    textColor: value.surfaceColor,
    brandColor: value.accentColor,
    accentColor: value.brandColor,
  }
}

/** Most frequent distinct colors of an image, largest area first. */
export function dominantColors(pixels: Uint8ClampedArray, limit = 5): string[] {
  const buckets = new Map<number, { count: number; sum: number[] }>()
  for (let index = 0; index < pixels.length; index += 4) {
    if (pixels[index + 3] < 128) continue
    const channels = [pixels[index], pixels[index + 1], pixels[index + 2]]
    const key = channels.reduce((acc, channel) => acc * 8 + (channel >> 5), 0)
    const bucket = buckets.get(key) ?? { count: 0, sum: [0, 0, 0] }
    bucket.count += 1
    channels.forEach((channel, position) => {
      bucket.sum[position] += channel
    })
    buckets.set(key, bucket)
  }

  const colors: number[][] = []
  for (const { count, sum } of [...buckets.values()].sort(
    (a, b) => b.count - a.count,
  )) {
    const color = sum.map((channel) => Math.round(channel / count))
    const distinct = colors.every(
      (other) =>
        Math.hypot(...other.map((channel, i) => channel - color[i])) > 40,
    )
    if (distinct) colors.push(color)
    if (colors.length === limit) break
  }

  return colors.map(
    (color) =>
      `#${color.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`,
  )
}

export function applyColors(
  value: Record<string, string>,
  colors: string[],
): Record<string, string> {
  const next = { ...value }
  PALETTE_KEYS.forEach((key, index) => {
    if (colors[index]) next[key] = colors[index]
  })
  return next
}

export function extractImageColors(url: string): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = 64
      canvas.height = 64
      const context = canvas.getContext('2d')
      if (!context) {
        reject(new Error('Canvas is not available.'))
        return
      }
      context.drawImage(image, 0, 0, 64, 64)
      try {
        resolve(dominantColors(context.getImageData(0, 0, 64, 64).data))
      } catch (error) {
        reject(error)
      }
    }
    image.onerror = () => reject(new Error('Logo could not be loaded.'))
    image.src = url
  })
}
