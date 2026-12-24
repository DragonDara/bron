import { useEffect, useState } from 'react';
import {
  getItemAvailability,
  ItemAvailability,
} from './availability-api';

export type AvailabilityTier = 0 | 1 | 2;

/**
 * Maps an item's availability to a sort tier:
 * - 0: Available / In Stock (sellable && (available_qty > 0 || available_qty == null)) or unknown/fail-open
 * - 1: Sold Out (sellable == false or available_qty <= 0, reason: PLAN_EXHAUSTED or FG_OUT_OF_STOCK)
 * - 2: Temporarily Unavailable / Other un-sellable reasons (BLOCKING_COMPONENT, MISSING_BOM, NOT_PRODUCED, etc.)
 */
export function getAvailabilityTier(availability?: ItemAvailability | null): AvailabilityTier {
  if (!availability) {
    // Fail-open: items without loaded/known availability stay at top so they aren't hidden
    return 0;
  }

  const isUnavailable =
    !availability.sellable ||
    (availability.available_qty != null && availability.available_qty <= 0);

  if (!isUnavailable) {
    return 0;
  }

  const reasonCode = availability.reason_code;
  if (reasonCode === 'PLAN_EXHAUSTED' || reasonCode === 'FG_OUT_OF_STOCK') {
    return 1;
  }

  return 2;
}

/**
 * Sorts menu items by availability tier:
 * Tier 0 (Available) -> Tier 1 (Sold Out) -> Tier 2 (Temporarily Unavailable).
 * Within each tier, items maintain alphabetical order by name.
 */
export function sortMenuItemsByAvailability<T extends { item: string; name: string }>(
  items: T[],
  availabilityMap: Record<string, ItemAvailability>
): T[] {
  return [...items].sort((a, b) => {
    const availA = availabilityMap[a.item];
    const availB = availabilityMap[b.item];
    const tierA = getAvailabilityTier(availA);
    const tierB = getAvailabilityTier(availB);

    if (tierA !== tierB) {
      return tierA - tierB;
    }

    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });
}

/** Lookups made in one tick are sent as a single batch request by the loader. */
const fetchAvailability = async (
  itemCodes: string[],
  branch: string,
  company: string,
): Promise<Record<string, ItemAvailability>> => {
  const entries = await Promise.all(
    itemCodes.map((item_code) =>
      getItemAvailability({ item_code, branch, company })
        .then((result) => [item_code, result] as const)
        // Fail-open: an item without data renders as available.
        .catch(() => null),
    ),
  );
  return Object.fromEntries(entries.filter((entry) => entry !== null));
};

export interface UseMenuAvailabilityResult {
  availabilityMap: Record<string, ItemAvailability>;
  refetchItem: (itemCode: string) => Promise<void>;
}

export function useMenuAvailability(
  items: Array<{ item: string }>,
  branch?: string,
  company?: string
): UseMenuAvailabilityResult {
  const [availabilityMap, setAvailabilityMap] = useState<Record<string, ItemAvailability>>({});

  const distinctItemCodes = Array.from(new Set(items.map((i) => i.item).filter(Boolean))).sort();
  const itemsKey = JSON.stringify(distinctItemCodes);

  useEffect(() => {
    let cancelled = false;
    const itemCodes = JSON.parse(itemsKey) as string[];

    if (!branch || !company || itemCodes.length === 0) {
      setAvailabilityMap((prev) => (Object.keys(prev).length > 0 ? {} : prev));
      return;
    }

    fetchAvailability(itemCodes, branch, company).then((next) => {
      if (!cancelled) setAvailabilityMap(next);
    });

    return () => {
      cancelled = true;
    };
  }, [itemsKey, branch, company]);

  const refetchItem = async (itemCode: string) => {
    if (!branch || !company || !itemCode) return;
    try {
      const result = await getItemAvailability(
        { item_code: itemCode, branch, company },
        { skipCache: true }
      );
      setAvailabilityMap((prev) => ({
        ...prev,
        [itemCode]: result,
      }));
    } catch {
      // Fail-open
    }
  };

  return { availabilityMap, refetchItem };
}
