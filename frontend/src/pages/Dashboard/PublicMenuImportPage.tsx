import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button, Card, Spinner, showToast } from '@ury/ui';
import { useBranchContext } from '../../context/BranchContext';
import { SearchableSelect, type Option } from '../../components/common/SearchableSelect';
import { PageToolbar } from '../../components/layout/PageToolbar';
import { CsvImportForm } from '../../components/public-menu/import/CsvImportForm';
import {
  ImportErrorList,
  ImportPreviewTable,
} from '../../components/public-menu/import/ImportPreviewTable';
import { translate } from '../../i18n/translate';
import { publicMenuService, type PublicMenuRestaurant } from '../../services/public-menu';
import {
  MAX_MENU_IMPORT_BYTES,
  downloadCsvFile,
  publicMenuImportService,
  type MenuImportPreview,
} from '../../services/public-menu-import';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function PublicMenuImportPage() {
  const { activeBranchId } = useBranchContext();
  const navigate = useNavigate();
  const restaurantRequest = useRef(0);
  const [restaurants, setRestaurants] = useState<PublicMenuRestaurant[]>([]);
  const [selectedRestaurant, setSelectedRestaurant] = useState('');
  const [restaurantLoading, setRestaurantLoading] = useState(true);
  const [restaurantError, setRestaurantError] = useState('');
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState('');
  const [csvContent, setCsvContent] = useState('');
  const [preview, setPreview] = useState<MenuImportPreview | null>(null);
  const [requestError, setRequestError] = useState('');

  const resetImport = useCallback(() => {
    setFileName('');
    setCsvContent('');
    setPreview(null);
    setRequestError('');
  }, []);

  const loadRestaurants = useCallback(async () => {
    const request = ++restaurantRequest.current;
    setRestaurantLoading(true);
    setRestaurantError('');
    setRestaurants([]);
    setSelectedRestaurant('');
    resetImport();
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
  }, [activeBranchId, resetImport]);

  useEffect(() => {
    void loadRestaurants();
  }, [loadRestaurants]);

  const handleTemplate = async () => {
    setBusy(true);
    try {
      downloadCsvFile(await publicMenuImportService.getTemplate());
    } catch (error) {
      showToast.error(errorMessage(error, translate('Failed to download the CSV template.')));
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async () => {
    if (!selectedRestaurant) return;
    setBusy(true);
    try {
      downloadCsvFile(await publicMenuImportService.exportItems(selectedRestaurant));
    } catch (error) {
      showToast.error(errorMessage(error, translate('Failed to export menu items CSV.')));
    } finally {
      setBusy(false);
    }
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !selectedRestaurant) return;
    resetImport();
    if (file.size > MAX_MENU_IMPORT_BYTES) {
      setRequestError(translate('CSV file must be under 2 MB.'));
      return;
    }

    setBusy(true);
    try {
      const content = await file.text();
      const result = await publicMenuImportService.preview(selectedRestaurant, content);
      setFileName(file.name);
      setCsvContent(content);
      setPreview(result);
    } catch (error) {
      setRequestError(errorMessage(error, translate('Failed to check the CSV file.')));
    } finally {
      setBusy(false);
    }
  };

  const handleCommit = async () => {
    if (!selectedRestaurant || !csvContent || !preview?.valid || busy) return;
    setBusy(true);
    setRequestError('');
    try {
      const result = await publicMenuImportService.commit(selectedRestaurant, csvContent);
      showToast.success(
        translate('Imported {{count}} menu items.', { count: result.summary.items }),
      );
      resetImport();
    } catch (error) {
      setRequestError(errorMessage(error, translate('Failed to import menu items CSV.')));
    } finally {
      setBusy(false);
    }
  };

  const restaurantOptions: Option[] = restaurants.map((restaurant) => ({
    value: restaurant.name,
    label: restaurant.name,
  }));

  return (
    <div className="space-y-6">
      <PageToolbar className="justify-between">
        <div>
          <h1 className="text-xl font-semibold text-foreground">
            {translate('Import menu items')}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {translate('Upload a CSV file, review the preview, then confirm the import.')}
          </p>
        </div>
        <Button variant="outline" onClick={() => navigate('/public-menu')}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          {translate('Back to menus')}
        </Button>
      </PageToolbar>

      <Card className="space-y-4 p-5">
        <div className="max-w-md">
          <label htmlFor="public-import-restaurant" className="mb-1.5 block text-sm font-medium">
            {translate('Restaurant')}
          </label>
          {restaurantLoading ? (
            <Spinner />
          ) : restaurantError ? (
            <div className="space-y-2">
              <p role="alert" className="text-sm text-destructive">{restaurantError}</p>
              <Button variant="outline" onClick={() => void loadRestaurants()}>
                {translate('Retry')}
              </Button>
            </div>
          ) : restaurants.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {translate('No manageable restaurants were found.')}
            </p>
          ) : (
            <SearchableSelect
              id="public-import-restaurant"
              value={selectedRestaurant}
              onChange={(_, value) => {
                setSelectedRestaurant(value);
                resetImport();
              }}
              options={restaurantOptions}
              disabled={busy}
            />
          )}
        </div>
        <CsvImportForm
          fileName={fileName}
          busy={busy}
          canImport={Boolean(selectedRestaurant)}
          onTemplate={() => void handleTemplate()}
          onExport={() => void handleExport()}
          onFile={(event) => void handleFile(event)}
        />
        <p className="text-sm text-muted-foreground">
          {translate('Images are not imported from CSV. Add photos to items manually.')}
        </p>
      </Card>

      {busy && !preview && <Spinner />}
      {requestError && <p role="alert" className="text-sm text-destructive">{requestError}</p>}
      {preview && !preview.valid && <ImportErrorList errors={preview.errors} />}
      {preview?.valid && preview.summary && (
        <>
          <ImportPreviewTable
            summary={preview.summary}
            items={preview.items ?? []}
            truncated={Boolean(preview.truncated)}
          />
          <div className="flex gap-2">
            <Button onClick={() => void handleCommit()} disabled={busy}>
              {busy ? <Spinner /> : translate('Import menu items')}
            </Button>
            <Button variant="outline" onClick={resetImport} disabled={busy}>
              {translate('Cancel')}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
