import { useId, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button, Input, Select, Switch, Textarea } from '@ury/ui';
import type { PublicMenuItemRow } from '../../services/public-menu';
import { translate } from '../../i18n/translate';
import { PriceInput } from './PriceInput';
import type { Draft, Variant } from './product-changes';

/** Form for one product; edits stay in the dialog's draft until it is saved. */
export function ProductDetails({
  item,
  courses,
  currency,
  menuLocked,
  itemLocked,
  onBack,
  onChange,
  onVariantChange,
}: {
  item: PublicMenuItemRow;
  courses: string[];
  currency?: string | null;
  menuLocked: boolean;
  itemLocked: boolean;
  onBack: () => void;
  onChange: (patch: Draft) => void;
  onVariantChange: (variant: string, patch: Partial<Variant>) => void;
}) {
  const priceLabel = currency ? `${translate('Price')}, ${currency}` : translate('Price');
  return (
    <div className="flex flex-col gap-4 p-5">
      <Button variant="ghost" size="sm" className="-ms-2 self-start md:hidden" onClick={onBack}>
        <ArrowLeft aria-hidden className="size-4" />
        {translate('All products')}
      </Button>

      <Field
        label={translate('Name')}
        hint={translate('Changes on the POS and in every menu with this product.')}
      >
        {(id, hintId) => (
          <Input
            id={id}
            aria-describedby={hintId}
            value={item.name}
            error={!item.name.trim()}
            maxLength={140}
            disabled={itemLocked}
            onChange={(event) => onChange({ name: event.target.value })}
          />
        )}
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label={priceLabel}>
          {(id) => (
            <PriceInput
              id={id}
              value={item.rate}
              disabled={menuLocked}
              onChange={(rate) => onChange({ rate })}
            />
          )}
        </Field>
        <Field label={translate('Category')}>
          {(id) => (
            <Select
              id={id}
              value={item.course}
              disabled={menuLocked}
              onChange={(event) => onChange({ course: event.target.value })}
            >
              <option value="">{translate('No category')}</option>
              {courses.map((course) => (
                <option key={course} value={course} translate="no">
                  {course}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>

      {item.variants.length > 0 && (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">{translate('Variants')}</legend>
          <div className="space-y-2">
            {item.variants.map((variant, index) => (
              <div key={variant.item_code} className="grid grid-cols-[minmax(0,1fr)_7rem] gap-2">
                <Input
                  aria-label={`${translate('Variant')} ${index + 1}`}
                  value={variant.name}
                  error={!variant.name.trim()}
                  maxLength={140}
                  disabled={itemLocked}
                  onChange={(event) =>
                    onVariantChange(variant.item_code, { name: event.target.value })
                  }
                />
                <PriceInput
                  className="text-end tabular-nums"
                  aria-label={`${translate('Price')}: ${variant.name}`}
                  value={variant.rate}
                  disabled={menuLocked}
                  onChange={(rate) => onVariantChange(variant.item_code, { rate })}
                />
              </div>
            ))}
          </div>
        </fieldset>
      )}

      <Field
        label={translate('Description')}
        hint={translate(
          'Guests see it when "Show description" is on in the settings of the category or product block.',
        )}
      >
        {(id, hintId) => (
          <Textarea
            id={id}
            aria-describedby={hintId}
            rows={3}
            maxLength={2000}
            value={item.description}
            disabled={itemLocked}
            onChange={(event) => onChange({ description: event.target.value })}
          />
        )}
      </Field>

      <div className="divide-y divide-border rounded-lg border border-border">
        <SwitchRow
          label={translate('On sale')}
          hint={translate('Available on the POS and in the QR menu.')}
          checked={!item.disabled}
          disabled={menuLocked}
          onChange={(checked) => onChange({ disabled: checked ? 0 : 1 })}
        />
        <SwitchRow
          label={translate('Show to guests')}
          hint={
            item.disabled
              ? translate('Put the product on sale first.')
              : translate('When off, the product stays on the POS only.')
          }
          checked={!item.disabled && !item.hide_in_public_menu}
          disabled={menuLocked || Boolean(item.disabled)}
          onChange={(checked) => onChange({ hide_in_public_menu: checked ? 0 : 1 })}
        />
        <SwitchRow
          label={translate('Recommended')}
          hint={translate('Highlighted in the QR menu.')}
          checked={Boolean(item.special_dish)}
          disabled={menuLocked}
          onChange={(checked) => onChange({ special_dish: checked ? 1 : 0 })}
        />
      </div>

      <Field label={translate('Allergens')}>
        {(id) => (
          <Input
            id={id}
            value={item.allergens}
            disabled={itemLocked}
            onChange={(event) => onChange({ allergens: event.target.value })}
          />
        )}
      </Field>
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: (id: string, hintId?: string) => ReactNode;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      {children(id, hintId)}
      {hint && (
        <p id={hintId} className="mt-1 text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

function SwitchRow({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <div>
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      </div>
      <Switch
        id={id}
        aria-describedby={`${id}-hint`}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
      />
    </div>
  );
}
