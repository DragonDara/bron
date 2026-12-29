import { useEffect, useMemo, useState } from 'react';
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  Spinner,
  showToast,
} from '@ury/ui';
import {
  publicMenuService,
  type PublicMenuItemRow,
  type PublicMenuItemTable,
} from '../../services/public-menu';
import { translate } from '../../i18n/translate';
import { toChanges, type Draft, type Variant } from './product-changes';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/** Spreadsheet-like editor for the restaurant's active menu. */
export function ProductGridDialog({
  open,
  restaurant,
  onClose,
  onSaved,
}: {
  open: boolean;
  restaurant: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [table, setTable] = useState<PublicMenuItemTable | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !restaurant) return;
    let active = true;
    setTable(null);
    setDrafts({});
    setError('');
    publicMenuService
      .listMenuItems(restaurant)
      .then((result) => {
        if (active) setTable(result);
      })
      .catch((loadError: unknown) => {
        if (active) setError(errorMessage(loadError, translate('Failed to load products.')));
      });
    return () => {
      active = false;
    };
  }, [open, restaurant]);

  const changes = useMemo(() => toChanges(table?.items ?? [], drafts), [drafts, table]);
  const rows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return (table?.items ?? []).filter(
      (item) =>
        !query ||
        [item.name, item.course, item.description].join(' ').toLocaleLowerCase().includes(query),
    );
  }, [search, table]);

  const close = () => {
    if (changes.length && !window.confirm(translate('Discard unsaved product changes?'))) {
      return;
    }
    onClose();
  };

  const edit = (code: string, patch: Draft) =>
    setDrafts((current) => ({ ...current, [code]: { ...current[code], ...patch } }));
  const editVariant = (code: string, variant: string, patch: Partial<Variant>) =>
    setDrafts((current) => ({
      ...current,
      [code]: {
        ...current[code],
        variants: {
          ...current[code]?.variants,
          [variant]: { ...current[code]?.variants?.[variant], ...patch },
        },
      },
    }));

  const save = async () => {
    setSaving(true);
    try {
      setTable(await publicMenuService.updateMenuItems(restaurant, changes));
      setDrafts({});
      showToast.success(translate('Products saved.'));
      onSaved();
    } catch (saveError) {
      showToast.error(errorMessage(saveError, translate('Failed to save products.')));
    } finally {
      setSaving(false);
    }
  };

  const menuLocked = !table?.can_edit_menu;
  const itemLocked = !table?.can_edit_items;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent onClose={close} className="flex max-h-[90vh] w-[95vw] max-w-6xl flex-col">
        <DialogHeader>
          <DialogTitle>{translate('Products')}</DialogTitle>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-3 p-6 pt-2">
          <p className="text-xs text-muted-foreground">
            {translate('Changes apply to the restaurant menu, including POS prices.')}
          </p>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {!table && !error && <Spinner />}
          {table && (
            <>
              {(menuLocked || itemLocked) && (
                <p className="text-xs text-muted-foreground">
                  {translate('Some columns are read-only for your role.')}
                </p>
              )}
              <Input
                type="search"
                aria-label={translate('Search products')}
                placeholder={translate('Search products')}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <div className="min-h-0 flex-1 overflow-auto rounded-md border border-border">
                <table className="w-full min-w-[60rem] text-left text-sm">
                  <thead className="sticky top-0 bg-card text-xs text-muted-foreground">
                    <tr>
                      {['Name', 'Description', 'Category', 'Price', 'Allergens', 'On menu', 'In QR Menu', 'Recommended'].map(
                        (heading) => (
                          <th key={heading} className="px-2 py-2 font-medium">
                            {translate(heading)}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((item) => {
                      const draft = drafts[item.item_code] ?? {};
                      const value = <K extends keyof PublicMenuItemRow>(key: K) =>
                        (draft as Partial<PublicMenuItemRow>)[key] ?? item[key];
                      return (
                        <tr key={item.item_code} className="border-t border-border align-top">
                          <td className="px-2 py-1">
                            <Input
                              size="sm"
                              aria-label={`${translate('Name')}: ${item.name}`}
                              value={value('name') as string}
                              disabled={itemLocked}
                              maxLength={140}
                              onChange={(event) => edit(item.item_code, { name: event.target.value })}
                            />
                            {item.variants.map((variant) => (
                              <div key={variant.item_code} className="mt-1 flex gap-1 pl-3">
                                <Input
                                  size="sm"
                                  aria-label={`${translate('Variant')}: ${variant.name}`}
                                  value={draft.variants?.[variant.item_code]?.name ?? variant.name}
                                  disabled={itemLocked}
                                  onChange={(event) =>
                                    editVariant(item.item_code, variant.item_code, {
                                      name: event.target.value,
                                    })
                                  }
                                />
                                <Input
                                  size="sm"
                                  type="number"
                                  min={0}
                                  step="0.01"
                                  className="w-28"
                                  aria-label={`${translate('Price')}: ${variant.name}`}
                                  value={draft.variants?.[variant.item_code]?.rate ?? variant.rate}
                                  disabled={menuLocked}
                                  onChange={(event) =>
                                    editVariant(item.item_code, variant.item_code, {
                                      rate: Number(event.target.value),
                                    })
                                  }
                                />
                              </div>
                            ))}
                          </td>
                          <td className="px-2 py-1">
                            <Input
                              size="sm"
                              aria-label={`${translate('Description')}: ${item.name}`}
                              value={value('description') as string}
                              disabled={itemLocked}
                              onChange={(event) =>
                                edit(item.item_code, { description: event.target.value })
                              }
                            />
                          </td>
                          <td className="px-2 py-1">
                            <Select
                              size="sm"
                              aria-label={`${translate('Category')}: ${item.name}`}
                              value={value('course') as string}
                              disabled={menuLocked}
                              onChange={(event) => edit(item.item_code, { course: event.target.value })}
                            >
                              <option value="">—</option>
                              {table.courses.map((course) => (
                                <option key={course} value={course}>
                                  {course}
                                </option>
                              ))}
                            </Select>
                          </td>
                          <td className="px-2 py-1">
                            <Input
                              size="sm"
                              type="number"
                              min={0}
                              step="0.01"
                              className="w-28"
                              aria-label={`${translate('Price')}: ${item.name}`}
                              value={value('rate') as number}
                              disabled={menuLocked}
                              onChange={(event) =>
                                edit(item.item_code, { rate: Number(event.target.value) })
                              }
                            />
                          </td>
                          <td className="px-2 py-1">
                            <Input
                              size="sm"
                              aria-label={`${translate('Allergens')}: ${item.name}`}
                              value={value('allergens') as string}
                              disabled={itemLocked}
                              onChange={(event) =>
                                edit(item.item_code, { allergens: event.target.value })
                              }
                            />
                          </td>
                          <td className="px-2 py-2 text-center">
                            <Checkbox
                              aria-label={`${translate('On menu')}: ${item.name}`}
                              checked={!value('disabled')}
                              disabled={menuLocked}
                              onChange={(event) =>
                                edit(item.item_code, { disabled: event.target.checked ? 0 : 1 })
                              }
                            />
                          </td>
                          <td className="px-2 py-2 text-center">
                            <Checkbox
                              aria-label={`${translate('In QR Menu')}: ${item.name}`}
                              checked={!value('hide_in_public_menu')}
                              disabled={menuLocked}
                              onChange={(event) =>
                                edit(item.item_code, {
                                  hide_in_public_menu: event.target.checked ? 0 : 1,
                                })
                              }
                            />
                          </td>
                          <td className="px-2 py-2 text-center">
                            <Checkbox
                              aria-label={`${translate('Recommended')}: ${item.name}`}
                              checked={Boolean(value('special_dish'))}
                              disabled={menuLocked}
                              onChange={(event) =>
                                edit(item.item_code, { special_dish: event.target.checked ? 1 : 0 })
                              }
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-end gap-2">
                <span className="mr-auto text-xs text-muted-foreground">
                  {translate('{{count}} products changed', { count: changes.length })}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!changes.length || saving}
                  onClick={() => setDrafts({})}
                >
                  {translate('Discard')}
                </Button>
                <Button size="sm" disabled={!changes.length || saving} onClick={() => void save()}>
                  {saving ? translate('Saving…') : translate('Save products')}
                </Button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
