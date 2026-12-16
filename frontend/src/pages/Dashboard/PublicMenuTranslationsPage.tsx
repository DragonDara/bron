import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Download, Save, Upload } from 'lucide-react';
import { Button, Card, Input, Spinner, Textarea, showToast } from '@ury/ui';
import { useBranchContext } from '../../context/BranchContext';
import { SearchableSelect, type Option } from '../../components/common/SearchableSelect';
import { PageToolbar } from '../../components/layout/PageToolbar';
import { translate } from '../../i18n/translate';
import {
  publicMenuService,
  type PublicMenuLocale,
  type PublicMenuRestaurant,
  type PublicMenuTranslationSource,
} from '../../services/public-menu';

type TranslationForm = {
  name: string;
  description: string;
};

const LOCALES: Array<{ value: PublicMenuLocale; label: string }> = [
  { value: 'ru', label: 'Russian' },
  { value: 'kk', label: 'Kazakh' },
  { value: 'en', label: 'English' },
];

function sourceKey(source: Pick<PublicMenuTranslationSource, 'type' | 'id'>) {
  return JSON.stringify([source.type, source.id]);
}

function toForms(
  sources: PublicMenuTranslationSource[],
  locale: PublicMenuLocale,
): Record<string, TranslationForm> {
  return Object.fromEntries(
    sources.map((source) => {
      const translation = source.translations[locale];
      return [
        sourceKey(source),
        {
          name: translation?.name ?? '',
          description: translation?.description ?? '',
        },
      ];
    }),
  );
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? translate(error.message) : fallback;
}

export function PublicMenuTranslationsPage() {
  const { activeBranchId } = useBranchContext();
  const navigate = useNavigate();
  const fileInput = useRef<HTMLInputElement>(null);
  const restaurantRequest = useRef(0);
  const translationRequest = useRef(0);
  const [restaurants, setRestaurants] = useState<PublicMenuRestaurant[]>([]);
  const [selectedRestaurant, setSelectedRestaurant] = useState('');
  const [restaurantLoading, setRestaurantLoading] = useState(true);
  const [restaurantError, setRestaurantError] = useState('');
  const [locale, setLocale] = useState<PublicMenuLocale>('ru');
  const [sources, setSources] = useState<PublicMenuTranslationSource[]>([]);
  const [forms, setForms] = useState<Record<string, TranslationForm>>({});
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [csvBusy, setCsvBusy] = useState(false);
  const [failedRows, setFailedRows] = useState<
    Array<{ row: number; type: string; id: string; reason: string }>
  >([]);

  const loadRestaurants = useCallback(async () => {
    const request = ++restaurantRequest.current;
    setRestaurantLoading(true);
    setRestaurantError('');
    setRestaurants([]);
    setSelectedRestaurant('');
    setSources([]);
    setForms({});
    try {
      const result = await publicMenuService.listRestaurants(activeBranchId);
      if (request !== restaurantRequest.current) return;
      setRestaurants(result);
      setSelectedRestaurant(result[0]?.name ?? '');
    } catch (error) {
      if (request === restaurantRequest.current) {
        setRestaurantError(errorMessage(error, translate('Failed to load restaurants.')));
      }
    } finally {
      if (request === restaurantRequest.current) setRestaurantLoading(false);
    }
  }, [activeBranchId]);

  const loadTranslations = useCallback(async () => {
    if (!selectedRestaurant) {
      translationRequest.current += 1;
      setSources([]);
      setForms({});
      setLoadError('');
      setLoading(false);
      return;
    }

    const request = ++translationRequest.current;
    setLoading(true);
    setLoadError('');
    setSources([]);
    setForms({});
    setFailedRows([]);
    try {
      const result = await publicMenuService.listTranslations(selectedRestaurant);
      if (request !== translationRequest.current) return;
      setSources(result);
      setForms(toForms(result, locale));
    } catch (error) {
      if (request === translationRequest.current) {
        setLoadError(errorMessage(error, translate('Failed to load menu translations.')));
      }
    } finally {
      if (request === translationRequest.current) setLoading(false);
    }
  }, [locale, selectedRestaurant]);

  useEffect(() => {
    void loadRestaurants();
  }, [loadRestaurants]);

  useEffect(() => {
    void loadTranslations();
  }, [loadTranslations]);

  const updateForm = (source: PublicMenuTranslationSource, form: TranslationForm) => {
    setForms((current) => ({ ...current, [sourceKey(source)]: form }));
  };

  const handleSave = async (source: PublicMenuTranslationSource) => {
    const key = sourceKey(source);
    const form = forms[key];
    if (!form || !selectedRestaurant) return;

    const restaurant = selectedRestaurant;
    setSavingKey(key);
    try {
      const updated = await publicMenuService.upsertTranslation(
        restaurant,
        source.type,
        source.id,
        locale,
        {
          name_text: form.name.trim() || null,
          description_text:
            source.type === 'category' ? null : form.description.trim() || null,
        },
      );
      if (restaurant !== selectedRestaurant) return;
      setSources((current) =>
        current.map((item) =>
          sourceKey(item) === key ? updated : item,
        ),
      );
      setForms((current) => ({ ...current, [key]: form }));
      showToast.success(translate('Translation saved.'));
    } catch (error) {
      showToast.error(errorMessage(error, translate('Failed to save translation.')));
    } finally {
      setSavingKey(null);
    }
  };

  const handleExport = async () => {
    if (!selectedRestaurant) return;
    setCsvBusy(true);
    try {
      const result = await publicMenuService.exportTranslations(
        selectedRestaurant,
        locale,
      );
      const url = URL.createObjectURL(
        new Blob([result.csv], { type: 'text/csv;charset=utf-8;' }),
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = result.file_name;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      showToast.success(translate('Translations CSV exported.'));
    } catch (error) {
      showToast.error(errorMessage(error, translate('Failed to export translations CSV.')));
    } finally {
      setCsvBusy(false);
    }
  };

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    if (!file || !selectedRestaurant) return;
    const input = event.currentTarget;
    if (file.size > 2 * 1024 * 1024) {
      showToast.error(translate('CSV file is too large.'));
      input.value = '';
      return;
    }

    const restaurant = selectedRestaurant;
    setCsvBusy(true);
    setFailedRows([]);
    try {
      const result = await publicMenuService.importTranslations(
        restaurant,
        locale,
        await file.text(),
      );
      if (result.success.count > 0) {
        showToast.success(
          translate('Imported {{count}} translations.', {
            count: result.success.count,
          }),
        );
      }
      if (result.failed_rows.length > 0) {
        showToast.error(
          translate('Some CSV rows could not be imported: {{count}}.', {
            count: result.failed_rows.length,
          }),
        );
      }
      await loadTranslations();
      if (restaurant === selectedRestaurant) {
        setFailedRows(result.failed_rows.slice(0, 10));
      }
    } catch (error) {
      showToast.error(errorMessage(error, translate('Failed to import translations CSV.')));
    } finally {
      input.value = '';
      setCsvBusy(false);
    }
  };

  const restaurantOptions: Option[] = restaurants.map((restaurant) => ({
    value: restaurant.name,
    label: restaurant.name,
  }));
  const localeOptions: Option[] = LOCALES.map(({ value, label }) => ({
    value,
    label: translate(label),
  }));
  const busy = restaurantLoading || loading || savingKey !== null || csvBusy;

  return (
    <div className="space-y-6">
      <PageToolbar className="justify-between">
        <div>
          <h1 className="text-xl font-semibold text-foreground">
            {translate('Menu translations')}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {translate('Edit menu item, variant, and section translations or import/export CSV.')}
          </p>
        </div>
        <Button variant="outline" onClick={() => navigate('/public-menu')}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          {translate('Back to menus')}
        </Button>
      </PageToolbar>

      <Card className="space-y-4 p-5">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="public-translations-restaurant" className="mb-1.5 block text-sm font-medium">
              {translate('Restaurant')}
            </label>
            {restaurantLoading ? (
              <Spinner />
            ) : restaurantError ? (
              <p role="alert" className="text-sm text-destructive">{restaurantError}</p>
            ) : restaurants.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {translate('No manageable restaurants were found.')}
              </p>
            ) : (
              <SearchableSelect
                id="public-translations-restaurant"
                value={selectedRestaurant}
                onChange={(_, value) => setSelectedRestaurant(value)}
                options={restaurantOptions}
                disabled={busy}
              />
            )}
          </div>
          <div>
            <label htmlFor="public-translations-locale" className="mb-1.5 block text-sm font-medium">
              {translate('Translation language')}
            </label>
            <SearchableSelect
              id="public-translations-locale"
              value={locale}
              onChange={(_, value) => {
                if (value === 'ru' || value === 'kk' || value === 'en') {
                  setLocale(value);
                }
              }}
              options={localeOptions}
              disabled={busy}
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleExport()}
            disabled={!selectedRestaurant || busy}
          >
            <Download className="mr-2 h-4 w-4" />
            {translate('Export CSV')}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => fileInput.current?.click()}
            disabled={!selectedRestaurant || busy}
          >
            <Upload className="mr-2 h-4 w-4" />
            {translate('Import CSV')}
          </Button>
          <Input
            ref={fileInput}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(event) => void handleImport(event)}
          />
        </div>
      </Card>

      {loadError && <p role="alert" className="text-sm text-destructive">{loadError}</p>}
      {loading && <Spinner />}
      {!loading && !loadError && sources.length === 0 && selectedRestaurant && (
        <Card className="p-5 text-sm text-muted-foreground">
          {translate('No active menu items, variants, or sections to translate.')}
        </Card>
      )}
      {!loading && sources.map((source) => {
        const key = sourceKey(source);
        const form = forms[key] ?? { name: '', description: '' };
        const current = source.translations[locale];
        const isDirty =
          form.name !== (current?.name ?? '') ||
          (source.type !== 'category' &&
            form.description !== (current?.description ?? ''));
        const sourceType =
          source.type === 'category'
            ? 'Section'
            : source.type === 'variant'
              ? 'Variant'
              : 'Menu item';

        return (
          <Card key={key} className="space-y-4 p-5">
            <div>
              <p className="text-xs font-medium uppercase text-muted-foreground">
                {translate(sourceType)}
              </p>
              <h2 className="mt-1 font-semibold text-foreground">{source.source_name}</h2>
              {source.source_description && (
                <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                  {source.source_description}
                </p>
              )}
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label htmlFor={`${key}-name`} className="mb-1.5 block text-sm font-medium">
                  {translate('Translated name')}
                </label>
                <Input
                  id={`${key}-name`}
                  value={form.name}
                  onChange={(event) => updateForm(source, { ...form, name: event.target.value })}
                  maxLength={140}
                  disabled={busy}
                />
              </div>
              {source.type !== 'category' && (
                <div>
                  <label htmlFor={`${key}-description`} className="mb-1.5 block text-sm font-medium">
                    {translate('Translated description')}
                  </label>
                  <Textarea
                    id={`${key}-description`}
                    value={form.description}
                    onChange={(event) =>
                      updateForm(source, { ...form, description: event.target.value })
                    }
                    rows={3}
                    disabled={busy}
                  />
                </div>
              )}
            </div>
            <div className="flex justify-end">
              <Button
                type="button"
                onClick={() => void handleSave(source)}
                disabled={!selectedRestaurant || !isDirty || busy}
              >
                <Save className="mr-2 h-4 w-4" />
                {translate('Save translation')}
              </Button>
            </div>
          </Card>
        );
      })}

      {failedRows.length > 0 && (
        <Card className="space-y-2 border-destructive/40 p-5">
          <h2 className="font-semibold">{translate('CSV rows with errors')}</h2>
          <ul className="space-y-1 text-sm text-destructive">
            {failedRows.map((row) => (
              <li key={`${row.row}-${row.type}-${row.id}`}>
                {translate('Row {{row}}: {{reason}}', {
                  row: row.row,
                  reason: row.reason,
                })}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
