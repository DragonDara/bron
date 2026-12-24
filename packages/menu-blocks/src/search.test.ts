import { describe, expect, it } from 'vitest'
import { fuzzySearch } from './search'

const dishes = [
  { name: 'Чизбургер', about: 'Говядина и сыр' },
  { name: 'Бургер', about: 'Говядина' },
  { name: 'Ёжики', about: 'Мясные шарики с рисом' },
  { name: 'Чай', about: 'Чёрный' },
]
const find = (query: string) =>
  fuzzySearch(dishes, query, (dish) => [
    { text: dish.name, weight: 1 },
    { text: dish.about, weight: 0.4 },
  ]).map((dish) => dish.name)

describe('fuzzySearch', () => {
  it('ranks word starts first and tolerates typos and ё', () => {
    expect(find('бургер')).toEqual(['Бургер', 'Чизбургер'])
    expect(find('бурегр')).toEqual(['Бургер'])
    expect(find('ежики')).toEqual(['Ёжики'])
    expect(find('черный')).toEqual(['Чай'])
  })

  it('requires every word to match and returns nothing for blank queries', () => {
    expect(find('говядина сыр')).toEqual(['Чизбургер'])
    expect(find('говядина рыба')).toEqual([])
    expect(find('  ')).toEqual([])
  })
})
