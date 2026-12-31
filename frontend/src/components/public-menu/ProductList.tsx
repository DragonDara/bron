import { useMemo, useState } from 'react';
import { Badge, Input, SegmentedControl, cn } from '@ury/ui';
import type { PublicMenuItemRow } from '../../services/public-menu';
import { translate } from '../../i18n/translate';
import { PriceInput } from './PriceInput';

type Filter = 'all' | 'hidden' | 'undescribed';

const FILTERS: Record<Filter, (item: PublicMenuItemRow) => boolean> = {
  all: () => true,
  hidden: (item) => Boolean(item.disabled || item.hide_in_public_menu),
  undescribed: (item) => !item.description.trim(),
};

/** Products grouped by category, with the price editable in place. */
export function ProductList({
  items,
  saved,
  changedCodes,
  selectedCode,
  currency,
  locked,
  onSelect,
  onRateChange,
}: {
  /** Products with the unsaved edits applied. */
  items: PublicMenuItemRow[];
  /** Filters use saved values, so a product stays put while it is being edited. */
  saved: PublicMenuItemRow[];
  changedCodes: Set<string>;
  selectedCode: string;
  currency?: string | null;
  locked: boolean;
  onSelect: (code: string) => void;
  onRateChange: (code: string, rate: number) => void;
}) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const groups = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    const result = new Map<string, PublicMenuItemRow[]>();
    saved.forEach((item, index) => {
      const text = [item.name, item.course, item.description].join(' ').toLocaleLowerCase();
      if (!FILTERS[filter](item) || (query && !text.includes(query))) return;
      result.set(item.course, [...(result.get(item.course) ?? []), items[index]]);
    });
    return [...result];
  }, [filter, items, saved, search]);

  const option = (value: Filter, label: string) => ({
    value,
    label: `${translate(label)} ${saved.filter(FILTERS[value]).length}`,
  });

  return (
    <>
      <div className="space-y-2 border-b border-border p-3">
        <Input
          type="search"
          variant="search"
          aria-label={translate('Search products')}
          placeholder={translate('Search products')}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <SegmentedControl
          aria-label={translate('Filter products')}
          className="max-w-full overflow-x-auto"
          value={filter}
          onChange={setFilter}
          options={[
            option('all', 'All'),
            option('hidden', 'Hidden from guests'),
            option('undescribed', 'No description'),
          ]}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!groups.length && (
          <p className="p-6 text-center text-sm text-muted-foreground">
            {translate('No products found.')}
          </p>
        )}
        {groups.map(([course, rows]) => (
          <section key={course} aria-label={course || translate('No category')}>
            <h3 className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-muted px-4 py-1.5 text-xs font-semibold text-muted-foreground">
              <span>
                <span translate="no">{course || translate('No category')}</span>{' '}
                <span className="font-normal">{rows.length}</span>
              </span>
              <span className="font-normal">{currency}</span>
            </h3>
            <ul>
              {rows.map((item) => (
                <ProductRow
                  key={item.item_code}
                  item={item}
                  changed={changedCodes.has(item.item_code)}
                  selected={item.item_code === selectedCode}
                  locked={locked}
                  onSelect={() => onSelect(item.item_code)}
                  onRateChange={(rate) => onRateChange(item.item_code, rate)}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

function ProductRow({
  item,
  changed,
  selected,
  locked,
  onSelect,
  onRateChange,
}: {
  item: PublicMenuItemRow;
  changed: boolean;
  selected: boolean;
  locked: boolean;
  onSelect: () => void;
  onRateChange: (rate: number) => void;
}) {
  const muted = Boolean(item.disabled || item.hide_in_public_menu);
  return (
    <li
      className={cn(
        'flex items-center gap-3 border-b border-border pe-4',
        selected ? 'bg-primary/10' : 'hover:bg-muted/50',
      )}
    >
      <button
        type="button"
        aria-current={selected}
        className="min-w-0 flex-1 py-2.5 ps-4 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        onClick={onSelect}
      >
        <span className="flex items-center gap-2">
          <span
            translate="no"
            className={cn('truncate text-sm font-medium', muted && 'text-muted-foreground')}
          >
            {item.name}
          </span>
          {item.disabled ? (
            <Badge size="tag" variant="tagDestructive">{translate('Not on sale')}</Badge>
          ) : (
            Boolean(item.hide_in_public_menu) && (
              <Badge size="tag">{translate('Hidden from guests')}</Badge>
            )
          )}
          {Boolean(item.special_dish) && (
            <Badge size="tag" variant="tagAccent">{translate('Recommended')}</Badge>
          )}
          {changed && (
            <span
              role="img"
              aria-label={translate('Changed')}
              title={translate('Changed')}
              className="size-2 shrink-0 rounded-full bg-primary"
            />
          )}
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
          {item.description.trim() ? (
            <span translate="no">{item.description.replace(/<[^>]*>/g, ' ').trim()}</span>
          ) : (
            translate('No description')
          )}
          {item.variants.length > 0 &&
            ` · ${translate('Variants: {{count}}', { count: item.variants.length })}`}
        </span>
      </button>
      <PriceInput
        size="sm"
        className="w-24 shrink-0 text-end tabular-nums"
        aria-label={`${translate('Price')}: ${item.name}`}
        value={item.rate}
        disabled={locked}
        onChange={onRateChange}
      />
    </li>
  );
}
