/** Small typo-tolerant search over the guest menu, in the spirit of Biztro's. */

export interface SearchableFields {
  /** Field text and how much a match in it counts. */
  text: string
  weight: number
}

export function normalizeSearchText(value: string): string {
  return value
    .toLocaleLowerCase()
    .replace(/ё/g, 'е')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
}

/** Edit distance counting swapped neighbours once, capped at `limit + 1`. */
function editDistance(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1
  let previous2: number[] = []
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i]
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let value = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, previous2[j - 2] + 1)
      }
      current.push(value)
    }
    previous2 = previous
    previous = current
  }
  return previous[b.length]
}

function tokenScore(token: string, text: string): number {
  const at = text.indexOf(token)
  if (at >= 0) return at === 0 || /[^\p{L}\p{N}]/u.test(text[at - 1]) ? 1 : 0.8

  const limit = token.length >= 7 ? 2 : token.length >= 4 ? 1 : 0
  if (!limit) return 0
  let best = limit + 1
  for (const word of text.split(/[^\p{L}\p{N}]+/u)) {
    // Compare against the start of the word so unfinished typing still matches.
    for (let length = token.length - 1; length <= token.length + 1; length += 1) {
      best = Math.min(best, editDistance(token, word.slice(0, length), limit))
    }
  }
  return best <= limit ? 0.6 - 0.1 * best : 0
}

/** Items matching every query word, best matches first. */
export function fuzzySearch<T>(
  entries: T[],
  query: string,
  fields: (entry: T) => SearchableFields[],
): T[] {
  const tokens = normalizeSearchText(query).split(/\s+/).filter(Boolean)
  if (!tokens.length) return []

  return entries
    .map((entry, order) => {
      const normalized = fields(entry).map(({ text, weight }) => ({
        text: normalizeSearchText(text),
        weight,
      }))
      let score = 0
      for (const token of tokens) {
        const best = Math.max(
          0,
          ...normalized.map(({ text, weight }) => tokenScore(token, text) * weight),
        )
        if (!best) return { entry, order, score: 0 }
        score += best
      }
      return { entry, order, score }
    })
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map((result) => result.entry)
}
