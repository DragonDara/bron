import { createBatchedLoader, type LoadOptions } from './batchedLoader';

export type { LoadOptions } from './batchedLoader';

export interface AvailabilityParams {
  item_code: string;
  branch: string;
  company: string;
  department?: string;
}

type AvailabilityScope = Omit<AvailabilityParams, 'item_code'>;

interface AvailabilityCall {
  get<T>(method: string, params?: object): Promise<T>;
  post<T>(method: string, params?: object): Promise<T>;
}

const MODULE = 'ury.ury.api.ury_availability';

/** Server-side limit is 500 (`MAX_BATCH_ITEMS`); stay well below it. */
const MAX_BATCH_SIZE = 200;

/**
 * Availability lookups shared by the POS and self-ordering apps: lookups made
 * in the same tick become one `get_menu_availability` request, concurrent
 * lookups of one item share a request, and results are cached for `ttlMs`.
 */
export function createAvailabilityLoader<TAvailability>(getCall: () => AvailabilityCall, ttlMs: number) {
  const loader = createBatchedLoader<AvailabilityScope, TAvailability>({
    ttlMs,
    maxBatchSize: MAX_BATCH_SIZE,
    groupKey: (scope) => [scope.branch, scope.company, scope.department || ''].join('::'),
    fetchBatch: async (scope, itemCodes) => {
      const call = getCall();
      if (itemCodes.length === 1) {
        const response = await call.get<{ message: TAvailability }>(`${MODULE}.get_item_availability`, {
          item_code: itemCodes[0],
          ...scope,
        });
        return { [itemCodes[0]]: response.message };
      }
      // POST keeps a large item list out of the URL.
      const response = await call.post<{ message: Record<string, TAvailability> }>(
        `${MODULE}.get_menu_availability`,
        { item_codes: JSON.stringify(itemCodes), ...scope },
      );
      return response.message ?? {};
    },
  });

  const scopeOf = ({ branch, company, department }: AvailabilityParams): AvailabilityScope => ({
    branch,
    company,
    department,
  });

  return {
    load: (params: AvailabilityParams, options?: LoadOptions) =>
      loader.load(scopeOf(params), params.item_code, options),
    invalidate: (params?: AvailabilityParams) => {
      if (!params) loader.invalidate();
      else loader.invalidate(scopeOf(params), params.item_code);
    },
  };
}
