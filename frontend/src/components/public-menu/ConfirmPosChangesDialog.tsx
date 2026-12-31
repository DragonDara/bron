import type { ReactNode } from 'react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@ury/ui';
import { formatCurrency } from '@ury/core';
import { translate } from '../../i18n/translate';
import type { NameChange, PriceChange } from './product-changes';

/** Lists the name and price edits that will also change outside the QR menu. */
export function ConfirmPosChangesDialog({
  open,
  names,
  prices,
  currency,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  names: NameChange[];
  prices: PriceChange[];
  currency?: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <DialogContent size="lg" onClose={onCancel} className="flex flex-col">
        <DialogHeader className="pb-4 pe-14">
          <DialogTitle>{translate('Save these changes?')}</DialogTitle>
          <DialogDescription>
            {translate('They apply outside the QR menu too.')}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 space-y-4 overflow-y-auto px-6 pb-6">
          {prices.length > 0 && (
            <ChangeList
              title={translate('Prices')}
              hint={translate('Change on the POS for this restaurant menu.')}
            >
              {prices.map((change) => (
                <li key={change.code} className="px-3 py-2">
                  <span className="block font-medium">{change.name}</span>
                  <FromTo
                    from={formatCurrency(change.from, currency)}
                    to={formatCurrency(change.to, currency)}
                  />
                </li>
              ))}
            </ChangeList>
          )}
          {names.length > 0 && (
            <ChangeList
              title={translate('Product names')}
              hint={translate('Change on the POS and in every menu with this product.')}
            >
              {names.map((change) => (
                <li key={change.code} className="px-3 py-2">
                  <FromTo from={change.from} to={change.to} />
                </li>
              ))}
            </ChangeList>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            {translate('Back to editing')}
          </Button>
          <Button onClick={onConfirm}>{translate('Save products')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ChangeList({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title}>
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="text-xs text-muted-foreground">{hint}</p>
      <ul className="mt-2 divide-y divide-border rounded-lg border border-border text-sm">
        {children}
      </ul>
    </section>
  );
}

function FromTo({ from, to }: { from: string; to: string }) {
  return (
    <span className="break-words tabular-nums">
      <span className="text-muted-foreground">{from}</span>
      {' → '}
      <span className="font-semibold">{to}</span>
    </span>
  );
}
