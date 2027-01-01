import { call } from '@ury/core';

export interface BillingQuote {
  subtotal: number;
  manual_discount_amount: number;
  discount_amount?: number;
  tax_amount: number;
  service_charge: number;
  service_charge_percentage: number;
  service_charge_skipped_reason?: 'outside_window' | 'manual_off' | string | null;
  service_charge_skipped_reasons?: string[];
  merged_service_charge?: number;
  merged_service_charge_skipped_reason?: 'outside_window' | 'manual_off' | string | null;
  merged_apply_service_charge?: number;
  grand_total: number;
  rounded_total: number;
  currency: string;
  apply_service_charge?: number;
  policy: {
    name?: string;
    policy_name?: string;
    discount_type?: 'Percentage' | 'Amount';
    value?: number;
    amount?: number;
    remaining_limit?: number | null;
    reason?: string;
  };
  merged_policy?: BillingQuote['policy'];
}

export async function getInvoiceBillingQuote(
  invoice: string,
  manualDiscountPercentage?: number,
  applyServiceCharge?: number,
  manualDiscountAmount?: number,
): Promise<BillingQuote> {
  const response = await call.get<{ message: BillingQuote }>(
    'ury.ury.api.pos_billing.get_invoice_billing_quote',
    {
      invoice,
      manual_discount_percentage: manualDiscountPercentage || 0,
      ...(applyServiceCharge === undefined ? {} : { apply_service_charge: applyServiceCharge }),
      ...(manualDiscountAmount ? { manual_discount_amount: manualDiscountAmount } : {}),
    },
  );
  return response.message;
}

export async function getCartServiceChargeQuote(input: {
  invoice?: string;
  items: Array<{ item: string; qty: number }>;
  pos_profile: string;
  order_type: string;
  customer?: string;
  table?: string;
  room?: string;
  performed_by?: string;
  apply_service_charge?: number;
}): Promise<BillingQuote> {
  const response = await call.post<{ message: BillingQuote }>(
    'ury.ury.api.pos_billing.get_cart_service_charge_quote',
    input,
  );
  return response.message;
}

export async function setInvoiceApplyServiceCharge(
  invoice: string,
  apply: boolean,
  returnQuote = false,
): Promise<{ custom_apply_service_charge: number; quote?: BillingQuote }> {
  const response = await call.post<{
    message: { custom_apply_service_charge: number; quote?: BillingQuote };
  }>('ury.ury.api.pos_billing.set_invoice_apply_service_charge', {
    invoice,
    apply: apply ? 1 : 0,
    return_quote: returnQuote ? 1 : 0,
  });
  return response.message;
}
