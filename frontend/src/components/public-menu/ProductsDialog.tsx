import { useEffect, useMemo, useState } from 'react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Spinner,
  cn,
  showToast,
} from '@ury/ui';
import { publicMenuService, type PublicMenuItemTable } from '../../services/public-menu';
import { translate } from '../../i18n/translate';
import { ConfirmPosChangesDialog } from './ConfirmPosChangesDialog';
import { ProductDetails } from './ProductDetails';
import { ProductList } from './ProductList';
import { posChanges, toChanges, withDraft, type Draft, type Variant } from './product-changes';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/** Products of the restaurant's active menu: a list with prices and one product's form. */
export function ProductsDialog({
  open,
  restaurant,
  currency,
  onClose,
  onSaved,
}: {
  open: boolean;
  restaurant: string;
  currency?: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [table, setTable] = useState<PublicMenuItemTable | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [selectedCode, setSelectedCode] = useState('');
  /** Phones show either the list or the form. */
  const [formOpen, setFormOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !restaurant) return;
    let active = true;
    setTable(null);
    setDrafts({});
    setSelectedCode('');
    setFormOpen(false);
    setConfirming(false);
    setError('');
    publicMenuService
      .listMenuItems(restaurant)
      .then((result) => {
        if (!active) return;
        setTable(result);
        setSelectedCode(result.items[0]?.item_code ?? '');
      })
      .catch((loadError: unknown) => {
        if (active) setError(errorMessage(loadError, translate('Failed to load products.')));
      });
    return () => {
      active = false;
    };
  }, [open, restaurant]);

  const saved = useMemo(() => table?.items ?? [], [table]);
  const changes = useMemo(() => toChanges(saved, drafts), [drafts, saved]);
  const changedCodes = useMemo(
    () => new Set(changes.map((change) => change.item_code as string)),
    [changes],
  );
  const items = useMemo(
    () => saved.map((item) => withDraft(item, drafts[item.item_code])),
    [drafts, saved],
  );
  const { names, prices } = useMemo(() => posChanges(saved, items), [items, saved]);
  const selected = items.find((item) => item.item_code === selectedCode);
  const unnamed = items.find(
    (item) => !item.name.trim() || item.variants.some((variant) => !variant.name.trim()),
  );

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

  const requestSave = () => {
    if (unnamed) {
      setSelectedCode(unnamed.item_code);
      setFormOpen(true);
      showToast.error(translate('Enter a name for the product and its variants.'));
      return;
    }
    if (names.length || prices.length) setConfirming(true);
    else void save();
  };

  const save = async () => {
    setConfirming(false);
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

  const menuLocked = saving || !table?.can_edit_menu;
  const itemLocked = saving || !table?.can_edit_items;

  return (
    <>
      <Dialog
        open={open}
        closeOnEscape={!confirming}
        onOpenChange={(next) => !next && close()}
      >
        <DialogContent
          onClose={close}
          className="flex h-[90vh] w-[95vw] max-w-6xl flex-col"
        >
          <header className="border-b border-border px-5 py-4 pe-14">
            <DialogTitle>{translate('Products')}</DialogTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              {translate('Changes apply to the restaurant menu, including POS prices.')}
            </p>
            {table && !(table.can_edit_menu && table.can_edit_items) && (
              <p className="mt-1 text-xs text-muted-foreground">
                {translate('Some fields are read-only for your role.')}
              </p>
            )}
          </header>
          {!table && (
            <div className="flex flex-1 items-center justify-center p-6">
              {error ? (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : (
                <Spinner />
              )}
            </div>
          )}
          {table && (
            <>
              <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
                <div
                  className={cn(
                    'min-h-0 flex-col border-border md:flex md:border-e',
                    formOpen ? 'hidden' : 'flex',
                  )}
                >
                  <ProductList
                    items={items}
                    saved={saved}
                    changedCodes={changedCodes}
                    selectedCode={selectedCode}
                    currency={currency}
                    locked={menuLocked}
                    onSelect={(code) => {
                      setSelectedCode(code);
                      setFormOpen(true);
                    }}
                    onRateChange={(code, rate) => edit(code, { rate })}
                  />
                </div>
                <div
                  className={cn(
                    'min-h-0 overflow-y-auto md:block',
                    formOpen ? 'block' : 'hidden',
                  )}
                >
                  {selected ? (
                    <ProductDetails
                      key={selected.item_code}
                      item={selected}
                      courses={table.courses}
                      currency={currency}
                      menuLocked={menuLocked}
                      itemLocked={itemLocked}
                      onBack={() => setFormOpen(false)}
                      onChange={(patch) => edit(selected.item_code, patch)}
                      onVariantChange={(variant, patch) =>
                        editVariant(selected.item_code, variant, patch)
                      }
                    />
                  ) : (
                    <p className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
                      {translate('Select a product to edit it.')}
                    </p>
                  )}
                </div>
              </div>
              <footer className="flex items-center justify-end gap-2 border-t border-border px-5 py-3">
                <span role="status" className="me-auto text-xs text-muted-foreground">
                  {changes.length > 0 &&
                    translate('{{count}} products changed', { count: changes.length })}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!changes.length || saving}
                  onClick={() => setDrafts({})}
                >
                  {translate('Discard')}
                </Button>
                <Button size="sm" disabled={!changes.length || saving} onClick={requestSave}>
                  {saving ? translate('Saving…') : translate('Save products')}
                </Button>
              </footer>
            </>
          )}
        </DialogContent>
      </Dialog>
      <ConfirmPosChangesDialog
        open={open && confirming}
        names={names}
        prices={prices}
        currency={currency}
        onCancel={() => setConfirming(false)}
        onConfirm={() => void save()}
      />
    </>
  );
}
