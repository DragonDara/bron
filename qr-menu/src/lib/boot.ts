import {
  publicMenuPayloadSchema,
  type PublicMenuPayload,
} from '@ury/menu-blocks'

export type { PublicMenuPayload } from '@ury/menu-blocks'

export function readBootPayload(
  value: unknown,
): PublicMenuPayload | undefined {
  const result = publicMenuPayloadSchema.safeParse(value)
  return result.success ? result.data : undefined
}
