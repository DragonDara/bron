import type { PublicMenuItemRow } from '../../services/public-menu';

export type Variant = PublicMenuItemRow['variants'][number];
export type Draft = Partial<Omit<PublicMenuItemRow, 'item_code' | 'variants'>> & {
  variants?: Record<string, Partial<Variant>>;
};

/** Turns edited cells into the API's change list, dropping untouched values. */
export function toChanges(
  items: PublicMenuItemRow[],
  drafts: Record<string, Draft>,
): Array<Record<string, unknown>> {
  return items.flatMap((item) => {
    const draft = drafts[item.item_code];
    if (!draft) return [];
    const { variants = {}, ...fields } = draft;
    const changed = Object.fromEntries(
      Object.entries(fields).filter(
        ([key, value]) => value !== item[key as keyof PublicMenuItemRow],
      ),
    );
    const changedVariants = item.variants.flatMap((variant) => {
      const edits = Object.entries(variants[variant.item_code] ?? {}).filter(
        ([key, value]) => value !== variant[key as keyof Variant],
      );
      return edits.length
        ? [{ item_code: variant.item_code, ...Object.fromEntries(edits) }]
        : [];
    });
    if (!Object.keys(changed).length && !changedVariants.length) return [];
    return [
      {
        item_code: item.item_code,
        ...changed,
        ...(changedVariants.length ? { variants: changedVariants } : {}),
      },
    ];
  });
}

/** The product as it will look once its draft is saved. */
export function withDraft(item: PublicMenuItemRow, draft?: Draft): PublicMenuItemRow {
  if (!draft) return item;
  const { variants = {}, ...fields } = draft;
  return {
    ...item,
    ...fields,
    variants: item.variants.map((variant) => ({ ...variant, ...variants[variant.item_code] })),
  };
}
