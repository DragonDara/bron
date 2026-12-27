import { call } from '@ury/core'
import { createAvailabilityLoader } from '@ury/core/availability'

/**
 * Read-only adapter for menu display. Order acceptance stays on sync_order /
 * server stock authority — never gate cart writes solely on this cache.
 */

export type AvailabilityReasonCode =
  | 'AVAILABLE'
  | 'NOT_PRODUCED'
  | 'PLAN_EXHAUSTED'
  | 'FG_OUT_OF_STOCK'
  | 'NO_ACTIVE_PLAN'
  | 'BLOCKING_COMPONENT'
  | 'MISSING_BOM'
  | 'MISSING_PRODUCTION_UNIT'
  | 'PRODUCTION_UNIT_DISABLED'
  | 'MISSING_DEPARTMENT'
  | 'DEPARTMENT_DISABLED'
  | 'CONFIGURATION_ERROR'

export interface ItemAvailability {
  item_code: string
  sellable: boolean
  /**
   * `null` means unconstrained (e.g. Always Available override) —
   * never treat as zero / out of stock.
   */
  available_qty: number | null
  production_policy: string | null
  company: string
  branch: string
  department: string | null
  production_unit: string | null
  warehouse: string | null
  plan_qty: number | null
  plan_remaining: number | null
  fg_available: number | null
  max_producible: number | null
  blocking_component: string | null
  reason_code: AvailabilityReasonCode | string
  as_of: string
}

export interface GetItemAvailabilityParams {
  item_code: string
  branch: string
  company: string
  department?: string
}

export const AVAILABILITY_REASON_MESSAGES: Record<string, string> = {
  AVAILABLE: 'Available',
  NOT_PRODUCED: 'Not available today',
  PLAN_EXHAUSTED: 'Sold out',
  FG_OUT_OF_STOCK: 'Sold out',
  NO_ACTIVE_PLAN: 'Not available today',
  BLOCKING_COMPONENT: 'Temporarily unavailable',
  MISSING_BOM: 'Temporarily unavailable',
  MISSING_PRODUCTION_UNIT: 'Temporarily unavailable',
  PRODUCTION_UNIT_DISABLED: 'Temporarily unavailable',
  MISSING_DEPARTMENT: 'Temporarily unavailable',
  DEPARTMENT_DISABLED: 'Temporarily unavailable',
  CONFIGURATION_ERROR: 'Temporarily unavailable',
}

const DEFAULT_UNAVAILABLE_MESSAGE = 'Currently unavailable'

export const getAvailabilityMessage = (reasonCode: string | null | undefined): string => {
  if (!reasonCode) return DEFAULT_UNAVAILABLE_MESSAGE
  return AVAILABILITY_REASON_MESSAGES[reasonCode] ?? DEFAULT_UNAVAILABLE_MESSAGE
}

const CACHE_TTL_MS = 30_000

// Cards mounted together share one batch request (see @ury/core/availability).
const loader = createAvailabilityLoader<ItemAvailability>(() => call, CACHE_TTL_MS)

export const invalidateAvailabilityCache = (params?: GetItemAvailabilityParams) => {
  loader.invalidate(params)
}

interface GetItemAvailabilityOptions {
  skipCache?: boolean
}

export const getItemAvailability = (
  params: GetItemAvailabilityParams,
  options: GetItemAvailabilityOptions = {}
): Promise<ItemAvailability> => loader.load(params, options)
