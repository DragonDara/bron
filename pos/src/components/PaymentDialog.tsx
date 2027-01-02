import React, { useState, useEffect } from 'react';
import { X, Coins, Printer } from 'lucide-react';
import { usePOSStore } from '../store/pos-store';
import { formatCurrency, parseFrappeError } from '@ury/core';
import { Button, Input, Dialog, DialogContent, showToast } from '@ury/ui';
import { call } from '@ury/core';
import { DEFAULT_PAYMENT_MODE } from '../data/order-types';
import { t } from '../i18n';
import {
  BillingQuote,
  getInvoiceBillingQuote,
  setInvoiceApplyServiceCharge,
} from '../lib/pos-billing-api';
import { printOrder } from '../lib/print';
import { resolvePrintFormat, type POSInvoice } from '../lib/invoice-api';
import {
  getServiceChargeUi,
  serviceChargeHintKey,
  shouldShowServiceChargeRow,
} from '../lib/service-charge-ui';


interface PaymentDialogProps {
  order?: (Pick<POSInvoice, 'custom_merged_pos_invoice' | 'custom_apply_service_charge' | 'order_type'> & { invoice_printed?: string | number }) | null;
  onClose: () => void;
  grandTotal: number;
  roundedTotal: number;
  invoice: string;
  customer: string;
  posProfile: string;
  table: string | null;
  tableLabel?: string | null;
  cashier: string;
  owner: string;
  fetchOrders: () => Promise<void>;
  clearSelectedOrder: () => void;
  discountPercentage?: number;
  discountAmount?: number;
}

const PaymentDialog: React.FC<PaymentDialogProps> = ({
  order,
  onClose,
  grandTotal,
  roundedTotal,
  invoice,
  customer,
  posProfile,
  table,
  tableLabel,
  cashier,
  owner,
  fetchOrders,
  clearSelectedOrder,
  discountPercentage,
  discountAmount
}) => {
  const { paymentModes, fetchPaymentModes, posProfile: storePosProfile, currencySymbol } = usePOSStore();
  const enablePaymentWithoutPrinting = Boolean(
    Number(storePosProfile?.enable_payment_without_printing) === 1 ||
    Number((storePosProfile as any)?.custom_enable_payment_without_printing) === 1
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [printInvoice, setPrintInvoice] = useState(enablePaymentWithoutPrinting);
  const [error, setError] = useState<string | null>(null);
  // Reopened orders keep their discount type: percentage wins, otherwise a fixed amount
  const initialDiscountType: 'percentage' | 'amount' =
    !discountPercentage && discountAmount && discountAmount > 0 ? 'amount' : 'percentage';
  const initialDiscountValue = discountPercentage
    ? String(discountPercentage)
    : (discountAmount && discountAmount > 0 ? String(discountAmount) : '');
  const [discountType, setDiscountType] = useState<'percentage' | 'amount'>(initialDiscountType);
  const [discountValue, setDiscountValue] = useState<string>(initialDiscountValue);
  // The discount value sent to the server: only what was applied, so the payment matches the total shown
  const [appliedDiscountValue, setAppliedDiscountValue] = useState<number | null>(
    initialDiscountValue ? parseFloat(initialDiscountValue) : null
  );
  const [quote, setQuote] = useState<BillingQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(true);
  const [paymentInputs, setPaymentInputs] = useState<{ [mode: string]: string }>({});
  const {
    serviceChargeApplies,
    showToggle: showServiceChargeToggle,
    percentage: serviceChargePercentage,
  } = getServiceChargeUi(storePosProfile, order?.order_type);
  const [applyServiceCharge, setApplyServiceCharge] = useState(
    order?.custom_apply_service_charge == null
      ? true
      : Number(order.custom_apply_service_charge) === 1
  );

  useEffect(() => {
    fetchPaymentModes();
  }, [fetchPaymentModes]);

  useEffect(() => {
    let active = true;
    setQuoteLoading(true);
    getInvoiceBillingQuote(
      invoice,
      discountType === 'percentage' ? appliedDiscountValue ?? 0 : 0,
      showServiceChargeToggle ? (applyServiceCharge ? 1 : 0) : undefined,
      discountType === 'amount' ? appliedDiscountValue ?? 0 : undefined,
    )
      .then((result) => {
        if (active) {
          setQuote(result);
          setError(null);
        }
      })
      .catch((err: Error) => {
        if (active) {
          setQuote(null);
          setError(err.message);
        }
      })
      .finally(() => {
        if (active) setQuoteLoading(false);
      });
    return () => { active = false; };
  }, [invoice, discountType, appliedDiscountValue, applyServiceCharge, showServiceChargeToggle]);

  const handleApplyServiceChargeChange = async (checked: boolean) => {
    setApplyServiceCharge(checked);
    try {
      const result = await setInvoiceApplyServiceCharge(invoice, checked, true);
      if (result.quote) {
        setQuote(result.quote);
        setError(null);
      }
    } catch (err: any) {
      setApplyServiceCharge(!checked);
      setError(err?.message || t('cart.service_charge_quote_error'));
    }
  };

  // baseTotal represents the amount before any invoice-level discount (like pricing rule or manual discount)
  const baseTotal = grandTotal + (discountAmount || 0);

  const handleApplyDiscount = () => {
    const value = parseFloat(discountValue);
    if (isNaN(value) || value <= 0) {
      setError(t('errors.invalid_discount'));
      return;
    }
    if (discountType === 'percentage') {
      if (value > 100) {
        setError(t('errors.discount_exceeds_max'));
        return;
      }
    } else if (value > baseTotal) {
      setError(t('errors.discount_amount_exceeds_total'));
      return;
    }
    setAppliedDiscountValue(value);
    setError(null);
  };

  // Editing the value after Apply drops the applied discount until Apply is clicked again
  const handleDiscountValueChange = (value: string) => {
    setDiscountValue(value);
    if (appliedDiscountValue !== null && parseFloat(value) !== appliedDiscountValue) {
      setAppliedDiscountValue(null);
    }
  };

  const handleDiscountTypeChange = (type: 'percentage' | 'amount') => {
    if (type === discountType) return;
    setDiscountType(type);
    setDiscountValue('');
    setAppliedDiscountValue(null);
    setError(null);
  };

  // Order summary logic
  const subtotal = quote?.subtotal ?? baseTotal;
  const appliedDiscount = quote?.manual_discount_amount ?? 0;
  const policyDetails = [quote?.policy, quote?.merged_policy].filter((policy) => policy?.name && (policy.amount || 0) > 0);
  const finalTotal = quote?.rounded_total ?? roundedTotal;
  const showServiceChargeBreakdown = shouldShowServiceChargeRow(serviceChargeApplies, Boolean(quote));
  const serviceChargeHint = serviceChargeHintKey(quote?.service_charge_skipped_reason);

  // Calculate split payment total
  const payments = paymentModes
    .map((mode) => {
      const amount = parseFloat(paymentInputs[mode] || '');
      return amount > 0 ? { mode_of_payment: mode, amount } : null;
    })
    .filter((payment): payment is { mode_of_payment: string; amount: number } => payment !== null);
  const paymentsTotal = payments.reduce((sum, payment) => sum + payment.amount, 0);
  const shortfall = finalTotal - paymentsTotal;
  const isShort = shortfall > 0.005;

  const finalAdjustment = finalTotal - (quote?.grand_total ?? grandTotal);
  const roundedFinalAdjustment = Math.round(finalAdjustment * 100) / 100;
  const showFinalAdjustment = Math.abs(roundedFinalAdjustment) > 0.001;

  useEffect(()=>{
    if(finalTotal && paymentModes.includes(DEFAULT_PAYMENT_MODE)){
      setPaymentInputs((prev) => Object.keys(prev).length <= 1
        ? { ...prev, [DEFAULT_PAYMENT_MODE]: String(finalTotal) }
        : prev);
    }
  },[finalTotal,paymentModes])

  // Helper to calculate remaining balance
  const getRemainingBalance = (currentId: string) => {
    const totalEntered = Object.entries(paymentInputs)
      .filter(([id]) => id !== currentId)
      .reduce((sum, entry) => sum + (parseFloat(entry[1]) || 0), 0);
    return Math.max(0, finalTotal - totalEntered);
  };

  // Handler for input focus to auto-fill remaining balance
  const handlePaymentInputFocus = (id: string) => {
    setPaymentInputs(inputs => {
      // Only auto-fill if the field is empty or zero
      if (!inputs[id] || parseFloat(inputs[id]) === 0) {
        const remaining = getRemainingBalance(id);
        return { ...inputs, [id]: remaining > 0 ? String(remaining) : '' };
      }
      return inputs;
    });
  };

  const handlePayment = async () => {
    const wasAlreadyPrinted = order ? String(order.invoice_printed) !== '0' : false;
    if (!enablePaymentWithoutPrinting && !wasAlreadyPrinted) {
      setError(t('errors.please_print_first'));
      showToast.error(t('errors.please_print_first'));
      return;
    }

    const shouldPrint = enablePaymentWithoutPrinting && printInvoice && storePosProfile;
    setIsProcessing(true);
    setError(null);
    try {
      // Save first and submit only after printing, so the printed bill already
      // carries the discount and payment modes and a printer failure leaves the
      // order unpaid.
      await call.post('ury.ury.doctype.ury_order.ury_order.make_invoice', {
        additionalDiscount: appliedDiscountValue,
        discountType,
        cashier,
        customer,
        invoice,
        owner,
        payments,
        pos_profile: posProfile,
        table,
        submit_invoice: shouldPrint ? 0 : 1,
      });

      if (shouldPrint) {
        try {
          await printOrder({
            orderId: invoice,
            posProfile: storePosProfile,
            printFormat: resolvePrintFormat(order || {}, storePosProfile.print_format),
          });
        } catch (printErr) {
          console.error('Print failed:', printErr);
          const reason = parseFrappeError(printErr, printErr instanceof Error ? printErr.message : String(printErr));
          const message = `${t('errors.print_failed', { reason })} ${t('payment.payment_not_processed')}`;
          setError(message);
          showToast.error(message);
          return;
        }
        await call.post('ury.ury.doctype.ury_order.ury_order.submit_order_invoice', { invoice });
      }

      showToast.success(t('payment.success', { amount: formatCurrency(paymentsTotal) }));
      onClose();
      clearSelectedOrder();
      await fetchOrders();
    } catch (err) {
      console.error('Payment failed:', err);
      setError(parseFrappeError(err, t('errors.payment_failed')));
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent variant="xlarge" className="bg-white w-full max-w-4xl max-h-dialog-max-h flex flex-col md:flex-row p-0" showCloseButton={false}>
        {/* Left Column - Discount and Payment Mode */}
        <div className="md:w-1/2 p-6 border-b md:border-b-0 md:border-e border-border overflow-y-auto">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-2xl font-bold text-gray-900">{t('payment.title')}</h2>
            <Button
              onClick={onClose}
              variant="ghost"
              size="icon"
              className="p-2"
            >
              <X className="w-5 h-5" />
            </Button>
          </div>

          {/* Discount Section (conditional) */}
          {storePosProfile?.enable_discount === 1 && (
            <div className="space-y-4 mb-6">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-semibold">
                  {t('payment.apply_discount')}
                </h3>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    onClick={() => handleDiscountTypeChange('percentage')}
                    variant={discountType === 'percentage' ? 'default' : 'outline'}
                    size="sm"
                    aria-pressed={discountType === 'percentage'}
                  >
                    {t('payment.discount_type_percentage')}
                  </Button>
                  <Button
                    type="button"
                    onClick={() => handleDiscountTypeChange('amount')}
                    variant={discountType === 'amount' ? 'default' : 'outline'}
                    size="sm"
                    aria-pressed={discountType === 'amount'}
                    aria-label={t('payment.discount_type_amount')}
                    title={t('payment.discount_type_amount')}
                  >
                    {currencySymbol || t('payment.discount_type_amount')}
                  </Button>
                </div>
              </div>
              <div className="flex gap-2">
                <Input
                  type="number"
                  value={discountValue}
                  onChange={(e) => handleDiscountValueChange(e.target.value)}
                  placeholder={discountType === 'amount' ? t('payment.discount_amount_placeholder') : t('payment.discount_placeholder')}
                  size="sm"
                  className="flex-1"
                />
                <Button
                  onClick={handleApplyDiscount}
                  variant="default"
                  size="sm"
                >
                  {t('common.apply')}
                </Button>
              </div>
            </div>
          )}

          {/* Payment Methods Section - Split Payment */}
          <div className="space-y-4 mb-6">
            <h3 className="text-lg font-semibold">{t('payment.payment_methods')}</h3>
            <div className="grid grid-cols-1 gap-3">
              {paymentModes.map((mode) => {
                const id = mode;
                return (
                  <div key={id} className="flex items-center gap-3">
                    <span className="w-24 font-medium">{mode}</span>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={paymentInputs[id] || ''}
                      onChange={e => setPaymentInputs(inputs => ({ ...inputs, [id]: e.target.value }))}
                      onFocus={() => handlePaymentInputFocus(id)}
                      placeholder={t('payment.amount_placeholder')}
                      className="flex-1"
                      size="sm"
                      disabled={isProcessing}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between mt-2 text-sm">
              <span className="font-medium">{t('payment.total_entered')}</span>
              <span className={`${isShort ? 'text-amber-700' : 'text-green-600'} font-semibold flex items-center gap-1`}>
                {formatCurrency(paymentsTotal)} / {formatCurrency(finalTotal)}
                {paymentsTotal > finalTotal && (
                  <span className="text-yellow-700 font-semibold">
                    <Coins className="inline w-4 h-4 ms-1 text-yellow-500" />
                    <span className="text-yellow-500 font-bold ms-1">{formatCurrency(paymentsTotal - finalTotal)}</span>
                  </span>
                )}
              </span>
            </div>
            {isShort && (
              <p role="status" className="text-amber-700 text-sm font-medium">
                {t('payment.short_by', { amount: formatCurrency(shortfall) })}
              </p>
            )}
            {paymentsTotal > finalTotal && (
              <p className="text-yellow-700 text-sm font-medium">
                {t('payment.change_due', { amount: formatCurrency(paymentsTotal - finalTotal) })}
              </p>
            )}
          </div>
        </div>

        {/* Right Column - Order Summary and Pay Button */}
        <div className="md:w-1/2 p-6 overflow-y-auto">
          {/* Error Message */}
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-red-700 text-sm">{error}</p>
            </div>
          )}

          {/* Order Summary */}
          <div className="space-y-3 mb-6">
            <h3 className="text-lg font-semibold">{t('payment.order_summary')}</h3>
            {tableLabel && (
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">{t('tables.table_name')}</span>
                <span className="font-medium">{tableLabel}</span>
              </div>
            )}
            <div className="space-y-2 text-sm">
              {/* Subtotal (Grand Total) */}
              <div className="flex justify-between">
                <span className="text-gray-600">{t('payment.subtotal')}</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              {/* Discount */}
              {appliedDiscount > 0 && (
                <div className="flex justify-between text-green-600">
                  <span>{t('payment.discount')}</span>
                  <span>-{formatCurrency(appliedDiscount)}</span>
                </div>
              )}
              {policyDetails.map((policy, index) => (
                <React.Fragment key={`${policy?.name}-${index}`}>
                  <div className="flex justify-between text-green-600">
                    <span>{t('payment.staff_policy_discount', { name: policy?.policy_name || policy?.name })} ({policy?.discount_type === 'Percentage' ? `${policy?.value}%` : formatCurrency(policy?.value || 0)})</span>
                    <span>-{formatCurrency(policy?.amount || 0)}</span>
                  </div>
                  {policy?.remaining_limit != null && (
                    <div className="text-xs text-gray-600">{t('payment.policy_limit_remaining', { amount: formatCurrency(policy.remaining_limit) })}</div>
                  )}
                </React.Fragment>
              ))}
              {quote?.policy?.reason && (
                <div className="text-xs text-gray-600">{t(`payment.policy_reason_${quote.policy.reason}`)}</div>
              )}
              {quote?.tax_amount !== undefined && quote.tax_amount !== 0 && (
                <div className="flex justify-between"><span>{t('payment.taxes')}</span><span>{formatCurrency(quote.tax_amount)}</span></div>
              )}
              {showServiceChargeBreakdown && (
                <>
                  <div className="flex justify-between">
                    <span>{t('payment.service_charge', {
                      percentage: quote?.service_charge_percentage || serviceChargePercentage,
                    })}</span>
                    <span>{formatCurrency(quote?.service_charge || 0)}</span>
                  </div>
                  {serviceChargeHint && (
                    <div className="text-xs text-amber-700">{t(serviceChargeHint)}</div>
                  )}
                </>
              )}
              {/* Adjustment (if any) */}
              {showFinalAdjustment && (
                <div className="flex justify-between text-blue-600">
                  <span>{t('payment.adjustment')}</span>
                  <span>{roundedFinalAdjustment > 0 ? '+' : ''}{formatCurrency(roundedFinalAdjustment)}</span>
                </div>
              )}
              {/* Final Total (Rounded) */}
              <div className="border-t pt-2">
                <div className="flex justify-between font-semibold text-lg">
                  <span>{t('payment.total')}</span>
                  <span>{formatCurrency(finalTotal)}</span>
                </div>
              </div>
            </div>
          </div>

          {showServiceChargeToggle && (
            <div className="mb-4 flex items-center gap-2">
              <input
                id="payment-apply-service-charge"
                type="checkbox"
                checked={applyServiceCharge}
                onChange={(e) => handleApplyServiceChargeChange(e.target.checked)}
                disabled={quoteLoading || isProcessing}
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer disabled:cursor-not-allowed"
              />
              <label
                htmlFor="payment-apply-service-charge"
                className="text-sm text-gray-700 cursor-pointer select-none"
              >
                {t('payment.apply_service_charge')}
                {serviceChargePercentage > 0 ? ` · ${serviceChargePercentage}%` : ''}
              </label>
            </div>
          )}

          {/* Print Invoice Checkbox */}
          {enablePaymentWithoutPrinting && (
            <div className="mb-4 flex items-center gap-2">
              <input
                id="print-invoice-checkbox"
                type="checkbox"
                checked={printInvoice}
                onChange={(e) => setPrintInvoice(e.target.checked)}
                disabled={isProcessing}
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
              />
              <label
                htmlFor="print-invoice-checkbox"
                className="text-sm font-medium text-gray-700 cursor-pointer select-none flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4 text-gray-500" />
                {t('payment.print_invoice')}
              </label>
            </div>
          )}

          {/* Payment Button */}
          <Button
            onClick={handlePayment}
            disabled={isProcessing || quoteLoading || !quote || payments.length === 0 || isShort}
            variant={isProcessing || quoteLoading || !quote || payments.length === 0 || isShort ? "secondary" : "default"}
            className="w-full"
          >
            {isProcessing ? t('payment.processing') : t('payment.pay_button', { amount: formatCurrency(paymentsTotal > 0 ? paymentsTotal : finalTotal) })}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default PaymentDialog;
