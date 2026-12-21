import { DINE_IN } from '../data/order-types';

export type ServiceChargeSkipReason = 'outside_window' | 'manual_off' | string | null | undefined;

export type ServiceChargeProfileFields = {
  custom_enable_service_charge?: number;
  custom_service_charge_mode?: string;
  custom_service_charge_order_types?: string;
  custom_service_charge_percentage?: number;
} | null | undefined;

export function getServiceChargeUi(
  posProfile: ServiceChargeProfileFields,
  orderType: string | null | undefined,
) {
  const serviceChargeApplies = Boolean(
    Number(posProfile?.custom_enable_service_charge) === 1 &&
      orderType === DINE_IN &&
      posProfile?.custom_service_charge_order_types === DINE_IN,
  );
  const mode = posProfile?.custom_service_charge_mode || 'Automatic';
  const showToggle = Boolean(serviceChargeApplies && mode === 'Manual');
  return {
    serviceChargeApplies,
    showToggle,
    mode,
    percentage: Number(posProfile?.custom_service_charge_percentage) || 0,
  };
}

/** Show the service-charge breakdown row whenever quote applies (including 0). */
export function shouldShowServiceChargeRow(
  serviceChargeApplies: boolean,
  hasQuote: boolean,
): boolean {
  return Boolean(serviceChargeApplies && hasQuote);
}

export function serviceChargeHintKey(reason: ServiceChargeSkipReason): string | null {
  if (reason === 'outside_window') return 'cart.service_charge_outside_hours';
  if (reason === 'manual_off') return 'cart.service_charge_off';
  return null;
}
