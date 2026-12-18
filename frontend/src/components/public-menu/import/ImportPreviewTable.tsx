import { Card } from '@ury/ui';
import { translate } from '../../../i18n/translate';
import type {
  MenuImportAction,
  MenuImportPlanItem,
  MenuImportRowError,
  MenuImportSummary,
} from '../../../services/public-menu-import';

const ACTION_LABELS: Record<MenuImportAction, string> = {
  create: 'New',
  update: 'Update',
  unchanged: 'No changes',
};

const MAX_ERRORS_SHOWN = 50;

export function ImportErrorList({ errors }: { errors: MenuImportRowError[] }) {
  return (
    <Card className="space-y-2 border-destructive/40 p-5">
      <h2 className="font-semibold">{translate('CSV rows with errors')}</h2>
      <ul role="alert" className="space-y-1 text-sm text-destructive">
        {errors.slice(0, MAX_ERRORS_SHOWN).map((error) => (
          <li key={error.row}>
            {translate('Row {{row}}: {{reason}}', {
              row: error.row,
              reason: error.errors.map((item) => item.message).join(' '),
            })}
          </li>
        ))}
      </ul>
      {errors.length > MAX_ERRORS_SHOWN && (
        <p className="text-sm text-muted-foreground">
          {translate('And {{count}} more rows with errors.', {
            count: errors.length - MAX_ERRORS_SHOWN,
          })}
        </p>
      )}
    </Card>
  );
}

export function ImportPreviewTable({
  summary,
  items,
  truncated,
}: {
  summary: MenuImportSummary;
  items: MenuImportPlanItem[];
  truncated: boolean;
}) {
  return (
    <Card className="space-y-4 p-5">
      <div>
        <h2 className="font-semibold">{translate('Import preview')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {translate(
            '{{create}} new, {{update}} updated, {{unchanged}} unchanged, {{courses}} new sections.',
            {
              create: summary.create,
              update: summary.update,
              unchanged: summary.unchanged,
              courses: summary.new_courses,
            },
          )}
        </p>
        {summary.images_skipped > 0 && (
          <p className="mt-1 text-sm text-muted-foreground">
            {translate(
              'Images are not imported from CSV ({{count}} skipped). Add photos to items manually.',
              { count: summary.images_skipped },
            )}
          </p>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-muted-foreground">
            <tr>
              <th className="py-2 pr-4 font-medium">{translate('Name')}</th>
              <th className="py-2 pr-4 font-medium">{translate('Section')}</th>
              <th className="py-2 pr-4 font-medium">{translate('Price')}</th>
              <th className="py-2 pr-4 font-medium">{translate('Variants')}</th>
              <th className="py-2 font-medium">{translate('Action')}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.item_code} className="border-b border-border/60 align-top">
                <td className="py-2 pr-4">
                  <span className="font-medium text-foreground">{item.name}</span>
                  {item.external_id && (
                    <span className="ml-2 text-xs text-muted-foreground">{item.external_id}</span>
                  )}
                </td>
                <td className="py-2 pr-4">{item.category ?? '—'}</td>
                <td className="py-2 pr-4">{item.price.toFixed(2)}</td>
                <td className="py-2 pr-4">
                  {item.variants.length > 0
                    ? item.variants
                        .map((variant) => `${variant.name} (${variant.price.toFixed(2)})`)
                        .join(', ')
                    : '—'}
                </td>
                <td className="py-2">{translate(ACTION_LABELS[item.action])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {truncated && (
        <p className="text-sm text-muted-foreground">
          {translate('Only the first {{count}} items are shown.', { count: items.length })}
        </p>
      )}
    </Card>
  );
}
