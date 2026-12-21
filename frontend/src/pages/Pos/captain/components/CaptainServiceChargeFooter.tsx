import { Button } from '@ury/ui';
import { formatCurrency } from '@ury/core';
import { t } from '../../i18n';
import type { BillingQuote } from '../../lib/pos-billing-api';
import {
  serviceChargeHintKey,
  shouldShowServiceChargeRow,
} from '../../lib/service-charge-ui';

type Props = {
  checkboxId: string;
  disabled: boolean;
  showToggle: boolean;
  applyServiceCharge: boolean;
  percentage: number;
  serviceChargeApplies: boolean;
  billingQuote?: BillingQuote;
  billingQuoteLoading: boolean;
  billingQuoteError: boolean;
  needsPerformer: boolean;
  onToggle: (checked: boolean) => void;
  onRetry: () => void;
};

export default function CaptainServiceChargeFooter({
  checkboxId,
  disabled,
  showToggle,
  applyServiceCharge,
  percentage,
  serviceChargeApplies,
  billingQuote,
  billingQuoteLoading,
  billingQuoteError,
  needsPerformer,
  onToggle,
  onRetry,
}: Props) {
  const hint = serviceChargeHintKey(billingQuote?.service_charge_skipped_reason);
  const showRow = shouldShowServiceChargeRow(serviceChargeApplies, Boolean(billingQuote));

  return (
    <>
      {showToggle && (
        <div className="mb-2 flex items-center gap-2">
          <input
            id={checkboxId}
            type="checkbox"
            checked={applyServiceCharge}
            onChange={(e) => onToggle(e.target.checked)}
            disabled={disabled}
            className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer disabled:cursor-not-allowed"
          />
          <label htmlFor={checkboxId} className="text-sm text-foreground">
            {t('cart.apply_service_charge')}
            {percentage > 0 ? ` · ${percentage}%` : ''}
          </label>
        </div>
      )}
      {showRow && billingQuote && (
        <div className="mb-2 flex items-center justify-between text-sm text-muted-foreground">
          <span>
            {t('cart.service_charge', {
              percentage: billingQuote.service_charge_percentage || percentage,
            })}
          </span>
          <span className="font-mono tabular-nums">{formatCurrency(billingQuote.service_charge || 0)}</span>
        </div>
      )}
      {hint && <p className="mb-2 text-xs text-amber-700">{t(hint)}</p>}
      {serviceChargeApplies && (billingQuoteLoading || billingQuoteError) && (
        <p className="mb-2 text-xs text-red-600" role="status">
          {needsPerformer
            ? t('errors.select_performer')
            : billingQuoteError
              ? t('cart.service_charge_quote_error')
              : t('cart.calculating_total')}
        </p>
      )}
      {billingQuoteError && (
        <Button variant="outline" className="mb-2 w-full" onClick={onRetry}>
          {t('cart.retry_total')}
        </Button>
      )}
    </>
  );
}
