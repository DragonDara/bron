import { describe, it, expect } from 'vitest';
import en from './locales/en.json';
import kk from './locales/kk.json';
import ru from './locales/ru.json';
import { SUPPORTED_LANGUAGES } from './config';
import { resolveLanguage } from './resolve-language';
import { ORDER_TYPES, orderTypeLabel } from '../data/order-types';

type Tree = { [k: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(tree)) {
    if (k === '_meta') continue;
    if (typeof v === 'string') out[prefix + k] = v;
    else Object.assign(out, flatten(v, `${prefix}${k}.`));
  }
  return out;
}

const placeholders = (s: string) => (s.match(/\{\{\w+\}\}/g) ?? []).sort().join(',');

describe.each([
  ['Russian', ru],
  ['Kazakh', kk],
])('%s locale', (_name, locale) => {
  const enFlat = flatten(en as Tree);
  const localeFlat = flatten(locale as Tree);

  it('has every English key', () => {
    const missing = Object.keys(enFlat).filter((k) => !(k in localeFlat));
    expect(missing).toEqual([]);
  });

  it('has no empty values', () => {
    const empty = Object.entries(localeFlat).filter(([, v]) => !v.trim()).map(([k]) => k);
    expect(empty).toEqual([]);
  });

  it('keeps interpolation placeholders identical to English', () => {
    const bad = Object.keys(enFlat).filter((k) => k in localeFlat && placeholders(enFlat[k]) !== placeholders(localeFlat[k]));
    expect(bad).toEqual([]);
  });

  it('translates every order type while stored values stay English', () => {
    for (const { value } of ORDER_TYPES) {
      expect(['Dine In', 'Take Away', 'Delivery', 'Phone In', 'Aggregators']).toContain(value);
      expect(orderTypeLabel(value)).toBeTruthy();
      const key = value.toLowerCase().replace(/ /g, '_');
      expect(localeFlat[`order_types.${key}`]).toBeTruthy();
    }
  });
});

describe('Arabic', () => {
  it('is not offered, and a terminal that used it falls back', () => {
    expect(SUPPORTED_LANGUAGES).not.toHaveProperty('ar');
    localStorage.setItem('ury_language', 'ar');
    expect(resolveLanguage()).toBe('en');
    localStorage.removeItem('ury_language');
  });
});
