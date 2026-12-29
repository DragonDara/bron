import { describe, expect, it } from 'vitest';
import { toChanges } from './product-changes';

const item = {
  item_code: 'PIZZA',
  name: 'Pizza',
  description: '',
  allergens: '',
  course: 'Main',
  rate: 3000,
  disabled: 0,
  special_dish: 0,
  hide_in_public_menu: 0,
  variants: [{ item_code: 'PIZZA-L', name: 'Large', rate: 4000 }],
};

describe('toChanges', () => {
  it('sends only the cells that differ, including variant prices', () => {
    expect(
      toChanges([item], {
        PIZZA: { name: 'Pizza', rate: 3200, variants: { 'PIZZA-L': { rate: 4500 } } },
      }),
    ).toEqual([
      { item_code: 'PIZZA', rate: 3200, variants: [{ item_code: 'PIZZA-L', rate: 4500 }] },
    ]);
  });

  it('ignores edits that were reverted', () => {
    expect(toChanges([item], { PIZZA: { rate: 3000 } })).toEqual([]);
  });
});
