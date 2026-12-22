import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Save } from 'lucide-react';
import { Button, Card, Checkbox, Input, Spinner, Textarea, showToast } from '@ury/ui';
import { useBranchContext } from '../../context/BranchContext';
import { SearchableSelect, type Option } from '../../components/common/SearchableSelect';
import { PageToolbar } from '../../components/layout/PageToolbar';
import { translate } from '../../i18n/translate';
import {
  publicMenuService,
  uploadPublicMenuImage,
  type PublicMenuProfile,
  type PublicMenuProfileUpdate,
  type PublicMenuRestaurant,
} from '../../services/public-menu';

type TextProfileField = Exclude<
  keyof PublicMenuProfileUpdate,
  'service_dine_in' | 'service_takeout' | 'service_delivery'
>;
type ImageProfileField = 'image' | 'public_banner';

const EMPTY_PROFILE: PublicMenuProfileUpdate = {
  image: '',
  public_slug: '',
  public_description: '',
  public_banner: '',
  public_phone: '',
  public_whatsapp: '',
  public_website: '',
  public_instagram: '',
  public_facebook: '',
  public_tiktok: '',
  public_twitter: '',
  service_dine_in: false,
  service_takeout: false,
  service_delivery: false,
  delivery_fee: '0',
};

const TEXT_FIELDS: Array<{ field: TextProfileField; label: string }> = [
  { field: 'public_slug', label: 'Public slug' },
  { field: 'public_phone', label: 'Phone' },
  { field: 'public_whatsapp', label: 'WhatsApp' },
  { field: 'public_website', label: 'Website' },
  { field: 'public_instagram', label: 'Instagram' },
  { field: 'public_facebook', label: 'Facebook' },
  { field: 'public_tiktok', label: 'TikTok' },
  { field: 'public_twitter', label: 'Twitter' },
];

function toEditableProfile(profile: PublicMenuProfile): PublicMenuProfileUpdate {
  return {
    image: profile.logo ?? '',
    public_slug: profile.slug ?? '',
    public_description: profile.description ?? '',
    public_banner: profile.banner ?? '',
    public_phone: profile.phone ?? '',
    public_whatsapp: profile.whatsapp ?? '',
    public_website: profile.website ?? '',
    public_instagram: profile.socials.instagram ?? '',
    public_facebook: profile.socials.facebook ?? '',
    public_tiktok: profile.socials.tiktok ?? '',
    public_twitter: profile.socials.twitter ?? '',
    service_dine_in: profile.services.dine_in,
    service_takeout: profile.services.takeout,
    service_delivery: profile.services.delivery,
    delivery_fee: String(profile.delivery_fee ?? 0),
  };
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? translate(error.message) : fallback;
}

export function PublicMenuProfilePage() {
  const { activeBranchId } = useBranchContext();
  const navigate = useNavigate();
  const [restaurants, setRestaurants] = useState<PublicMenuRestaurant[]>([]);
  const [selectedRestaurant, setSelectedRestaurant] = useState('');
  const [restaurantLoading, setRestaurantLoading] = useState(true);
  const [restaurantError, setRestaurantError] = useState('');
  const [profile, setProfile] = useState<PublicMenuProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [form, setForm] = useState<PublicMenuProfileUpdate>(EMPTY_PROFILE);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<ImageProfileField | null>(null);
  const restaurantRequest = useRef(0);
  const profileRequest = useRef(0);

  const loadRestaurants = useCallback(async () => {
    const request = ++restaurantRequest.current;
    setRestaurantLoading(true);
    setRestaurantError('');
    setRestaurants([]);
    setSelectedRestaurant('');
    setProfile(null);
    setForm(EMPTY_PROFILE);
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

  const loadProfile = useCallback(async () => {
    if (!selectedRestaurant) {
      profileRequest.current += 1;
      setProfile(null);
      setProfileError('');
      setProfileLoading(false);
      setForm(EMPTY_PROFILE);
      return;
    }

    const request = ++profileRequest.current;
    setProfileLoading(true);
    setProfileError('');
    setProfile(null);
    try {
      const result = await publicMenuService.getProfile(selectedRestaurant);
      if (request !== profileRequest.current) return;
      setProfile(result);
      setForm(toEditableProfile(result));
    } catch (error) {
      if (request === profileRequest.current) {
        setProfileError(errorMessage(error, translate('Failed to load public profile.')));
      }
    } finally {
      if (request === profileRequest.current) setProfileLoading(false);
    }
  }, [selectedRestaurant]);

  useEffect(() => {
    void loadRestaurants();
  }, [loadRestaurants]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const updateText = (field: TextProfileField, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleImageChange = async (
    field: ImageProfileField,
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file || !selectedRestaurant) return;

    const restaurant = selectedRestaurant;
    setUploading(field);
    try {
      const fileUrl = await uploadPublicMenuImage(file);
      if (restaurant === selectedRestaurant) updateText(field, fileUrl);
      showToast.success(translate('Image uploaded successfully.'));
    } catch (error) {
      showToast.error(errorMessage(error, translate('Failed to upload image.')));
    } finally {
      event.target.value = '';
      setUploading(null);
    }
  };

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedRestaurant) return;

    setSaving(true);
    try {
      const updated = await publicMenuService.updateProfile(selectedRestaurant, form);
      setProfile(updated);
      setForm(toEditableProfile(updated));
      showToast.success(translate('Public profile saved.'));
    } catch (error) {
      showToast.error(errorMessage(error, translate('Failed to save public profile.')));
    } finally {
      setSaving(false);
    }
  };

  const restaurantOptions: Option[] = restaurants.map((restaurant) => ({
    value: restaurant.name,
    label: restaurant.name,
  }));
  const address = profile
    ? Object.values(profile.address).filter(Boolean).join(', ')
    : '';
  const openingHours = profile?.opening_hours
    ? Object.entries(profile.opening_hours.days).flatMap(([day, windows]) =>
        windows.map(
          (window) =>
            `${translate(`${day.charAt(0).toUpperCase()}${day.slice(1)}`)}: ${window.opens}–${window.closes}`,
        ),
      )
    : [];
  const formDisabled = saving || profileLoading || uploading !== null || !profile;

  return (
    <div className="space-y-6">
      <PageToolbar className="justify-between">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{translate('Public profile')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {translate('Manage the information shown on the public QR menu.')}
          </p>
        </div>
        <Button variant="outline" onClick={() => navigate('/public-menu')}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          {translate('Back to menus')}
        </Button>
      </PageToolbar>

      <Card className="p-5">
        <label htmlFor="public-profile-restaurant" className="mb-2 block text-sm font-medium">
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
            id="public-profile-restaurant"
            value={selectedRestaurant}
            options={restaurantOptions}
            placeholder={translate('Select a restaurant')}
            strict
            onChange={(_, value) => setSelectedRestaurant(value)}
            disabled={uploading !== null || saving}
          />
        )}
      </Card>

      {profileLoading && <div className="flex justify-center py-8"><Spinner /></div>}
      {profileError && (
        <Card className="space-y-3 p-5">
          <p role="alert" className="text-sm text-destructive">{profileError}</p>
          <Button variant="outline" onClick={() => void loadProfile()}>
            {translate('Retry')}
          </Button>
        </Card>
      )}

      {profile && !profileLoading && (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
          <form onSubmit={handleSave} className="space-y-6">
            <Card className="space-y-5 p-5">
              <h2 className="text-lg font-semibold">{translate('Public details')}</h2>
              <div className="grid gap-4 md:grid-cols-2">
                {TEXT_FIELDS.map(({ field, label }) => (
                  <div key={field} className="space-y-2">
                    <label htmlFor={field} className="text-sm font-medium">
                      {translate(label)}
                    </label>
                    <Input
                      id={field}
                      value={form[field]}
                      onChange={(event) => updateText(field, event.target.value)}
                      disabled={formDisabled}
                      maxLength={field === 'public_slug' ? 63 : 140}
                    />
                  </div>
                ))}
                <div className="space-y-2 md:col-span-2">
                  <label htmlFor="public_description" className="text-sm font-medium">
                    {translate('Description')}
                  </label>
                  <Textarea
                    id="public_description"
                    value={form.public_description}
                    onChange={(event) => updateText('public_description', event.target.value)}
                    disabled={formDisabled}
                    maxLength={2000}
                    rows={4}
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="delivery_fee" className="text-sm font-medium">
                    {translate('Delivery fee')}
                    {profile.currency ? ` (${profile.currency})` : ''}
                  </label>
                  <Input
                    id="delivery_fee"
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.delivery_fee}
                    onChange={(event) => updateText('delivery_fee', event.target.value)}
                    disabled={formDisabled}
                  />
                </div>
              </div>
            </Card>

            <Card className="space-y-5 p-5">
              <h2 className="text-lg font-semibold">{translate('Public images')}</h2>
              <div className="grid gap-5 md:grid-cols-2">
                {([
                  { field: 'image', label: 'Logo' },
                  { field: 'public_banner', label: 'Banner' },
                ] as const).map(({ field, label }) => (
                  <div key={field} className="space-y-2">
                    <label htmlFor={`${field}-upload`} className="text-sm font-medium">
                      {translate(label)}
                    </label>
                    <Input
                      id={`${field}-upload`}
                      type="file"
                      accept="image/*"
                      onChange={(event) => void handleImageChange(field, event)}
                      disabled={formDisabled}
                    />
                    {form[field] && (
                      <img
                        src={form[field]}
                        alt={translate(`${label} preview`)}
                        className="max-h-40 max-w-full rounded-md object-contain"
                      />
                    )}
                    {uploading === field && (
                      <span className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Spinner />
                        {translate('Uploading image...')}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </Card>

            <Card className="space-y-4 p-5">
              <h2 className="text-lg font-semibold">{translate('Services')}</h2>
              <div className="flex flex-wrap gap-6">
                {([
                  { field: 'service_dine_in', label: 'Dine in' },
                  { field: 'service_takeout', label: 'Takeout' },
                  { field: 'service_delivery', label: 'Delivery' },
                ] as const).map(({ field, label }) => (
                  <label key={field} htmlFor={field} className="flex items-center gap-2">
                    <Checkbox
                      id={field}
                      checked={form[field]}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, [field]: event.target.checked }))
                      }
                      disabled={formDisabled}
                    />
                    <span className="text-sm font-medium">{translate(label)}</span>
                  </label>
                ))}
              </div>
            </Card>

            <div className="flex justify-end">
              <Button type="submit" disabled={formDisabled}>
                <Save className="mr-2 h-4 w-4" />
                {saving ? translate('Saving...') : translate('Save profile')}
              </Button>
            </div>
          </form>

          <Card className="h-fit space-y-5 p-5">
            <h2 className="text-lg font-semibold">{translate('Location')}</h2>
            <div>
              <h3 className="text-sm font-medium">{translate('Address')}</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {address || translate('No address linked.')}
              </p>
            </div>
            <div>
              <h3 className="text-sm font-medium">{translate('Opening hours')}</h3>
              {openingHours.length > 0 ? (
                <ul className="mt-1 space-y-1 text-sm text-muted-foreground">
                  {openingHours.map((line, index) => <li key={`${line}-${index}`}>{line}</li>)}
                </ul>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">
                  {translate('No opening schedule configured.')}
                </p>
              )}
              {profile.opening_hours?.timezone && (
                <p className="mt-2 text-xs text-muted-foreground">
                  {translate('Timezone')}: {profile.opening_hours.timezone}
                </p>
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
