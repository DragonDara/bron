import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Save } from 'lucide-react';
import { Button, Card, Input, Spinner, showToast } from '@ury/ui';
import { useBranchContext } from '../../context/BranchContext';
import { SearchableSelect, type Option } from '../../components/common/SearchableSelect';
import { PageToolbar } from '../../components/layout/PageToolbar';
import { translate } from '../../i18n/translate';
import {
  publicMenuService,
  uploadPublicMenuImage,
  type PublicMenuLocale,
  type PublicMenuRestaurant,
  type PublicMenuSection,
  type PublicMenuSectionUpdate,
} from '../../services/public-menu';

type SectionForm = {
  public_cover_image: string;
  public_sort_order: string;
  translations: Record<PublicMenuLocale, string>;
};

const LOCALE_FIELDS: Array<{ locale: PublicMenuLocale; label: string }> = [
  { locale: 'ru', label: 'Russian name' },
  { locale: 'kk', label: 'Kazakh name' },
  { locale: 'en', label: 'English name' },
];

function toSectionForm(section: PublicMenuSection): SectionForm {
  return {
    public_cover_image: section.cover_image ?? '',
    public_sort_order: String(section.sort_order),
    translations: { ...section.translations },
  };
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? translate(error.message) : fallback;
}

export function PublicMenuSectionsPage() {
  const { activeBranchId } = useBranchContext();
  const navigate = useNavigate();
  const [restaurants, setRestaurants] = useState<PublicMenuRestaurant[]>([]);
  const [selectedRestaurant, setSelectedRestaurant] = useState('');
  const [restaurantLoading, setRestaurantLoading] = useState(true);
  const [restaurantError, setRestaurantError] = useState('');
  const [sections, setSections] = useState<PublicMenuSection[]>([]);
  const [forms, setForms] = useState<Record<string, SectionForm>>({});
  const [sectionsLoading, setSectionsLoading] = useState(false);
  const [sectionsError, setSectionsError] = useState('');
  const [savingSection, setSavingSection] = useState<string | null>(null);
  const [uploadingSection, setUploadingSection] = useState<string | null>(null);
  const restaurantRequest = useRef(0);
  const sectionRequest = useRef(0);

  const loadRestaurants = useCallback(async () => {
    const request = ++restaurantRequest.current;
    setRestaurantLoading(true);
    setRestaurantError('');
    setRestaurants([]);
    setSelectedRestaurant('');
    setSections([]);
    setForms({});
    try {
      const results = await publicMenuService.listRestaurants(activeBranchId);
      if (request !== restaurantRequest.current) return;
      setRestaurants(results);
      setSelectedRestaurant(results[0]?.name ?? '');
    } catch (error) {
      if (request === restaurantRequest.current) {
        setRestaurantError(errorMessage(error, translate('Failed to load restaurants.')));
      }
    } finally {
      if (request === restaurantRequest.current) setRestaurantLoading(false);
    }
  }, [activeBranchId]);

  const loadSections = useCallback(async () => {
    if (!selectedRestaurant) {
      sectionRequest.current += 1;
      setSections([]);
      setForms({});
      setSectionsError('');
      setSectionsLoading(false);
      return;
    }

    const request = ++sectionRequest.current;
    setSectionsLoading(true);
    setSectionsError('');
    setSections([]);
    setForms({});
    try {
      const results = await publicMenuService.listSections(selectedRestaurant);
      if (request !== sectionRequest.current) return;
      const nextForms: Record<string, SectionForm> = {};
      for (const section of results) {
        nextForms[section.name] = toSectionForm(section);
      }
      setSections(results);
      setForms(nextForms);
    } catch (error) {
      if (request === sectionRequest.current) {
        setSectionsError(errorMessage(error, translate('Failed to load menu sections.')));
      }
    } finally {
      if (request === sectionRequest.current) setSectionsLoading(false);
    }
  }, [selectedRestaurant]);

  useEffect(() => {
    void loadRestaurants();
  }, [loadRestaurants]);

  useEffect(() => {
    void loadSections();
  }, [loadSections]);

  const updateForm = (
    sectionName: string,
    update: (current: SectionForm) => SectionForm,
  ) => {
    setForms((current) => {
      const sectionForm = current[sectionName];
      return sectionForm
        ? { ...current, [sectionName]: update(sectionForm) }
        : current;
    });
  };

  const handleImageChange = async (
    sectionName: string,
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const restaurant = selectedRestaurant;
    setUploadingSection(sectionName);
    try {
      const fileUrl = await uploadPublicMenuImage(file);
      if (restaurant === selectedRestaurant) {
        updateForm(sectionName, (current) => ({
          ...current,
          public_cover_image: fileUrl,
        }));
      }
      showToast.success(translate('Image uploaded successfully.'));
    } catch (error) {
      showToast.error(errorMessage(error, translate('Failed to upload image.')));
    } finally {
      event.target.value = '';
      setUploadingSection(null);
    }
  };

  const handleSave = async (
    event: React.FormEvent<HTMLFormElement>,
    section: PublicMenuSection,
  ) => {
    event.preventDefault();
    const form = forms[section.name];
    if (!selectedRestaurant || !form) return;

    const sortOrder = Number(form.public_sort_order);
    if (!form.public_sort_order.trim() || !Number.isInteger(sortOrder)) {
      showToast.error(translate('Section order must be a whole number.'));
      return;
    }

    const update: PublicMenuSectionUpdate = {
      public_cover_image: form.public_cover_image || null,
      public_sort_order: sortOrder,
      translations: form.translations,
    };
    const restaurant = selectedRestaurant;
    setSavingSection(section.name);
    try {
      const updated = await publicMenuService.updateSection(
        restaurant,
        section.name,
        update,
      );
      if (restaurant === selectedRestaurant) {
        setSections((current) =>
          current.map((item) => (item.name === updated.name ? updated : item)),
        );
        setForms((current) => ({ ...current, [updated.name]: toSectionForm(updated) }));
        showToast.success(translate('Menu section saved.'));
      }
    } catch (error) {
      showToast.error(errorMessage(error, translate('Failed to save menu section.')));
    } finally {
      setSavingSection(null);
    }
  };

  const restaurantOptions: Option[] = restaurants.map((restaurant) => ({
    value: restaurant.name,
    label: restaurant.name,
  }));
  const selectionDisabled = savingSection !== null || uploadingSection !== null;

  return (
    <div className="space-y-6">
      <PageToolbar className="justify-between">
        <div>
          <h1 className="text-xl font-semibold text-foreground">
            {translate('Menu sections')}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {translate('Manage the public sections used by the active menu.')}
          </p>
        </div>
        <Button variant="outline" onClick={() => navigate('/public-menu')}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          {translate('Back to menus')}
        </Button>
      </PageToolbar>

      <Card className="space-y-3 p-5">
        <label
          htmlFor="public-sections-restaurant"
          className="block text-sm font-medium"
        >
          {translate('Restaurant')}
        </label>
        {restaurantLoading ? (
          <Spinner />
        ) : restaurantError ? (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-destructive">{restaurantError}</p>
            <Button variant="outline" onClick={() => void loadRestaurants()}>
              {translate('Retry')}
            </Button>
          </div>
        ) : restaurants.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {translate('No manageable restaurants are available for this branch.')}
          </p>
        ) : (
          <SearchableSelect
            id="public-sections-restaurant"
            value={selectedRestaurant}
            options={restaurantOptions}
            placeholder={translate('Select a restaurant')}
            strict
            disabled={selectionDisabled}
            onChange={(_, value) => setSelectedRestaurant(value)}
          />
        )}
        <p className="text-sm text-muted-foreground">
          {translate('Section fields and translations are shared anywhere a course is used. This page does not create, rename, or delete courses.')}
        </p>
      </Card>

      {sectionsLoading && <div className="flex justify-center py-8"><Spinner /></div>}
      {sectionsError && (
        <Card className="space-y-3 p-5">
          <p role="alert" className="text-sm text-destructive">{sectionsError}</p>
          <Button variant="outline" onClick={() => void loadSections()}>
            {translate('Retry')}
          </Button>
        </Card>
      )}
      {!sectionsLoading && !sectionsError && selectedRestaurant && sections.length === 0 && (
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">
            {translate('No sections are used by the active menu.')}
          </p>
        </Card>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        {sections.map((section) => {
          const form = forms[section.name];
          const busy =
            savingSection === section.name || uploadingSection === section.name;
          if (!form) return null;

          return (
            <Card key={section.name} className="space-y-5 p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold">{section.course}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {translate('Item count: {{count}}', { count: section.item_count })}
                  </p>
                </div>
                <span className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
                  {translate('Shared course')}
                </span>
              </div>

              <form
                className="space-y-4"
                onSubmit={(event) => void handleSave(event, section)}
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <label
                      htmlFor={`section-order-${section.name}`}
                      className="text-sm font-medium"
                    >
                      {translate('Public order')}
                    </label>
                    <Input
                      id={`section-order-${section.name}`}
                      type="number"
                      step="1"
                      required
                      value={form.public_sort_order}
                      disabled={busy}
                      onChange={(event) =>
                        updateForm(section.name, (current) => ({
                          ...current,
                          public_sort_order: event.target.value,
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <label
                      htmlFor={`section-cover-${section.name}`}
                      className="text-sm font-medium"
                    >
                      {translate('Section cover')}
                    </label>
                    <Input
                      id={`section-cover-${section.name}`}
                      type="file"
                      accept="image/*"
                      disabled={busy}
                      onChange={(event) => void handleImageChange(section.name, event)}
                    />
                    {form.public_cover_image && (
                      <img
                        src={form.public_cover_image}
                        alt={translate('Section cover preview')}
                        className="max-h-36 max-w-full rounded-md object-contain"
                      />
                    )}
                    {uploadingSection === section.name && (
                      <span className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Spinner />
                        {translate('Uploading image...')}
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  {LOCALE_FIELDS.map(({ locale, label }) => (
                    <div key={locale} className="space-y-2">
                      <label
                        htmlFor={`section-name-${locale}-${section.name}`}
                        className="text-sm font-medium"
                      >
                        {translate(label)}
                      </label>
                      <Input
                        id={`section-name-${locale}-${section.name}`}
                        maxLength={140}
                        value={form.translations[locale]}
                        disabled={busy}
                        onChange={(event) =>
                          updateForm(section.name, (current) => ({
                            ...current,
                            translations: {
                              ...current.translations,
                              [locale]: event.target.value,
                            },
                          }))
                        }
                      />
                    </div>
                  ))}
                </div>

                <div className="flex justify-end">
                  <Button type="submit" disabled={busy}>
                    <Save className="mr-2 h-4 w-4" />
                    {savingSection === section.name
                      ? translate('Saving...')
                      : translate('Save section')}
                  </Button>
                </div>
              </form>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
