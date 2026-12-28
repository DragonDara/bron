import { call } from '@ury/core';
import type { PublicMenuPayload } from '@ury/menu-blocks';
import type {
  PublicMenuEditorTheme,
  PublicMenuEditorThemeInput,
} from '@ury/menu-blocks/editor';

export interface PublicMenuRestaurant {
  name: string;
  branch: string;
  public_slug?: string;
  public_menu_enabled: number;
  active_public_menu?: string;
  public_url?: string | null;
}

export interface PublicMenuProfile {
  name: string;
  description?: string | null;
  logo?: string | null;
  banner?: string | null;
  slug?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  website?: string | null;
  socials: {
    instagram?: string | null;
    facebook?: string | null;
    tiktok?: string | null;
    twitter?: string | null;
  };
  services: {
    dine_in: boolean;
    takeout: boolean;
    delivery: boolean;
  };
  delivery_fee: number;
  address: Record<string, string>;
  opening_hours: {
    timezone: string;
    days: Record<string, Array<{ service: string; opens: string; closes: string }>>;
  } | null;
  currency: string | null;
}

export interface PublicMenuProfileUpdate {
  image: string;
  public_slug: string;
  public_description: string;
  public_banner: string;
  public_phone: string;
  public_whatsapp: string;
  public_website: string;
  public_instagram: string;
  public_facebook: string;
  public_tiktok: string;
  public_twitter: string;
  service_dine_in: boolean;
  service_takeout: boolean;
  service_delivery: boolean;
  delivery_fee: string;
}

export type PublicMenuLocale = 'ru' | 'kk' | 'en';

export interface PublicMenuSection {
  name: string;
  course: string;
  cover_image: string | null;
  sort_order: number;
  item_count: number;
  translations: Record<PublicMenuLocale, string>;
}

export interface PublicMenuSectionUpdate {
  public_cover_image: string | null;
  public_sort_order: number;
  translations: Record<PublicMenuLocale, string>;
}

export type PublicMenuTranslationType = 'item' | 'variant' | 'category';

export interface PublicMenuTranslationSource {
  type: PublicMenuTranslationType;
  id: string;
  source_name: string;
  source_description: string;
  translations: Partial<
    Record<PublicMenuLocale, { name?: string; description?: string }>
  >;
}

export interface PublicMenuTranslationUpdate {
  name_text: string | null;
  description_text: string | null;
}

export interface PublicMenuTranslationImportResult {
  success: {
    locale: PublicMenuLocale;
    count: number;
    item_count: number;
    variant_count: number;
    category_count: number;
  };
  failed_rows: Array<{
    row: number;
    type: string;
    id: string;
    reason: string;
  }>;
}

export interface PublicMenuRecord {
  name: string;
  title: string;
  status: 'Draft' | 'Published';
  published_at?: string | null;
  modified?: string;
  is_active: boolean;
  has_layout?: boolean;
  has_unpublished_changes?: boolean;
}

export interface PublicMenuEditorResponse {
  menu: {
    name: string;
    title: string;
    status: 'Draft' | 'Published';
    is_active?: boolean;
    has_unpublished_changes?: boolean;
    published_ago_seconds?: number | null;
    snapshot_version: number;
    font_theme: string | null;
    color_theme: string | null;
    modified: string;
  };
  payload: PublicMenuPayload;
  themes: PublicMenuEditorTheme[];
  public_url: string | null;
}

interface DeletePublicMenuResponse {
  name: string;
  deleted: boolean;
}

interface DeletePublicMenuThemeResponse {
  name: string;
  deleted: boolean;
}

function unwrap<T>(result: unknown): T {
  if (result && typeof result === 'object' && 'message' in result) {
    return (result as { message: T }).message;
  }
  return result as T;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function getUploadedFileUrl(result: unknown): string | undefined {
  const body = isRecord(result) && 'message' in result ? result.message : result;
  return isRecord(body) &&
    typeof body.file_url === 'string' &&
    body.file_url.startsWith('/files/')
    ? body.file_url
    : undefined;
}

interface FrappeWindow extends Window {
  csrf_token?: string;
}

const BACKGROUND_MAX_SIDE = 1920;

/** Downscales large photos so guests on mobile data are not sent the original. */
export async function resizeImage(file: File, maxSide = BACKGROUND_MAX_SIDE): Promise<File> {
  if (!file.type.startsWith('image/') || typeof createImageBitmap !== 'function') {
    return file;
  }
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  if (scale === 1) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  if (!context) return file;
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.85),
  );
  return blob
    ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' })
    : file;
}

export async function uploadPublicMenuImage(
  file: File,
  attachTo?: { doctype: string; docname: string; fieldname: string },
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Choose an image file.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image size must be under 5MB.');
  }

  const formData = new FormData();
  formData.append('file', file, file.name);
  formData.append('is_private', '0');
  if (attachTo) {
    formData.append('doctype', attachTo.doctype);
    formData.append('docname', attachTo.docname);
    formData.append('fieldname', attachTo.fieldname);
  }

  const baseUrl = import.meta.env.VITE_FRAPPE_BASE_URL ?? '';
  const response = await fetch(`${baseUrl}/api/method/upload_file`, {
    method: 'POST',
    body: formData,
    headers: {
      Accept: 'application/json',
      'X-Frappe-CSRF-Token': (window as FrappeWindow).csrf_token ?? '',
    },
    credentials: 'include',
  });
  const result: unknown = await response.json();
  if (!response.ok) {
    throw new Error('Image upload failed.');
  }

  const fileUrl = getUploadedFileUrl(result);
  if (!fileUrl) {
    throw new Error('The upload response did not contain a public file URL.');
  }
  return fileUrl;
}

export interface PublicMenuItemRow {
  item_code: string;
  name: string;
  description: string;
  allergens: string;
  course: string;
  rate: number;
  disabled: number;
  special_dish: number;
  hide_in_public_menu: number;
  variants: Array<{ item_code: string; name: string; rate: number }>;
}

export interface PublicMenuItemTable {
  can_edit_menu: boolean;
  can_edit_items: boolean;
  courses: string[];
  items: PublicMenuItemRow[];
}

export const publicMenuService = {
  async listMenuItems(restaurant: string): Promise<PublicMenuItemTable> {
    const result = await call.get<PublicMenuItemTable>(
      'ury.ury.api.public_menu_catalog.list_public_menu_items',
      { restaurant },
    );
    return unwrap<PublicMenuItemTable>(result);
  },

  async updateMenuItems(
    restaurant: string,
    changes: Array<Record<string, unknown>>,
  ): Promise<PublicMenuItemTable> {
    const result = await call.post<PublicMenuItemTable>(
      'ury.ury.api.public_menu_catalog.update_public_menu_items',
      { restaurant, changes: JSON.stringify(changes) },
    );
    return unwrap<PublicMenuItemTable>(result);
  },

  async listRestaurants(branch: string): Promise<PublicMenuRestaurant[]> {
    const result = await call.get<PublicMenuRestaurant[]>(
      'ury.ury.api.public_menu_admin.list_manageable_restaurants',
      { branch },
    );
    return unwrap<PublicMenuRestaurant[]>(result);
  },

  async listMenus(restaurant: string): Promise<PublicMenuRecord[]> {
    const result = await call.get<PublicMenuRecord[]>(
      'ury.ury.api.public_menu_admin.list_public_menus',
      { restaurant },
    );
    return unwrap<PublicMenuRecord[]>(result);
  },

  async getProfile(restaurant: string): Promise<PublicMenuProfile> {
    const result = await call.get<PublicMenuProfile>(
      'ury.ury.api.public_menu_admin.get_public_profile',
      { restaurant },
    );
    return unwrap<PublicMenuProfile>(result);
  },

  async updateProfile(
    restaurant: string,
    profile: PublicMenuProfileUpdate,
  ): Promise<PublicMenuProfile> {
    const result = await call.post<PublicMenuProfile>(
      'ury.ury.api.public_menu_admin.update_public_profile',
      { restaurant, profile: JSON.stringify(profile) },
    );
    return unwrap<PublicMenuProfile>(result);
  },

  async listSections(restaurant: string): Promise<PublicMenuSection[]> {
    const result = await call.get<PublicMenuSection[]>(
      'ury.ury.api.public_menu_admin.list_public_menu_sections',
      { restaurant },
    );
    return unwrap<PublicMenuSection[]>(result);
  },

  async updateSection(
    restaurant: string,
    course: string,
    section: PublicMenuSectionUpdate,
  ): Promise<PublicMenuSection> {
    const result = await call.post<PublicMenuSection>(
      'ury.ury.api.public_menu_admin.update_public_menu_section',
      { restaurant, course, section: JSON.stringify(section) },
    );
    return unwrap<PublicMenuSection>(result);
  },

  async listTranslations(
    restaurant: string,
  ): Promise<PublicMenuTranslationSource[]> {
    const result = await call.get<PublicMenuTranslationSource[]>(
      'ury.ury.api.public_menu_translations.list_public_menu_translations',
      { restaurant },
    );
    return unwrap<PublicMenuTranslationSource[]>(result);
  },

  async upsertTranslation(
    restaurant: string,
    entityType: PublicMenuTranslationType,
    entityId: string,
    locale: PublicMenuLocale,
    translation: PublicMenuTranslationUpdate,
  ): Promise<PublicMenuTranslationSource> {
    const result = await call.post<PublicMenuTranslationSource>(
      'ury.ury.api.public_menu_translations.upsert_public_menu_translation',
      {
        restaurant,
        entity_type: entityType,
        entity_id: entityId,
        locale,
        translation: JSON.stringify(translation),
      },
    );
    return unwrap<PublicMenuTranslationSource>(result);
  },

  async exportTranslations(
    restaurant: string,
    locale: PublicMenuLocale,
  ): Promise<{ file_name: string; csv: string }> {
    const result = await call.get<{ file_name: string; csv: string }>(
      'ury.ury.api.public_menu_translations.export_public_menu_translations',
      { restaurant, locale },
    );
    return unwrap<{ file_name: string; csv: string }>(result);
  },

  async importTranslations(
    restaurant: string,
    locale: PublicMenuLocale,
    csvContent: string,
  ): Promise<PublicMenuTranslationImportResult> {
    const result = await call.post<PublicMenuTranslationImportResult>(
      'ury.ury.api.public_menu_translations.import_public_menu_translations',
      { restaurant, locale, csv_content: csvContent },
    );
    return unwrap<PublicMenuTranslationImportResult>(result);
  },

  async createMenu(restaurant: string, title: string): Promise<PublicMenuRecord> {
    const result = await call.post<PublicMenuRecord>(
      'ury.ury.api.public_menu_admin.create_public_menu',
      { restaurant, title },
    );
    return unwrap<PublicMenuRecord>(result);
  },

  async renameMenu(name: string, title: string): Promise<PublicMenuRecord> {
    const result = await call.post<PublicMenuRecord>(
      'ury.ury.api.public_menu_admin.rename_public_menu',
      { name, title },
    );
    return unwrap<PublicMenuRecord>(result);
  },

  async duplicateMenu(name: string, title: string): Promise<PublicMenuRecord> {
    const result = await call.post<PublicMenuRecord>(
      'ury.ury.api.public_menu_admin.duplicate_public_menu',
      { name, title },
    );
    return unwrap<PublicMenuRecord>(result);
  },

  async deleteMenu(name: string): Promise<DeletePublicMenuResponse> {
    const result = await call.post<DeletePublicMenuResponse>(
      'ury.ury.api.public_menu_admin.delete_public_menu',
      { name },
    );
    return unwrap<DeletePublicMenuResponse>(result);
  },

  async publishMenu(name: string): Promise<PublicMenuRecord> {
    const result = await call.post<PublicMenuRecord>(
      'ury.ury.api.public_menu_admin.publish_public_menu',
      { name },
    );
    return unwrap<PublicMenuRecord>(result);
  },

  async getEditorPayload(name: string): Promise<PublicMenuEditorResponse> {
    const result = await call.get<PublicMenuEditorResponse>(
      'ury.ury.api.public_menu_admin.get_editor_payload',
      { name },
    );
    return unwrap<PublicMenuEditorResponse>(result);
  },

  async saveTheme(
    restaurant: string,
    theme: PublicMenuEditorThemeInput,
  ): Promise<PublicMenuEditorTheme> {
    const result = await call.post<PublicMenuEditorTheme>(
      'ury.ury.api.public_menu_admin.save_public_menu_theme',
      {
        restaurant,
        name: theme.id,
        theme_name: theme.name,
        theme_type: theme.type,
        theme_json: JSON.stringify(theme.value),
      },
    );
    return unwrap<PublicMenuEditorTheme>(result);
  },

  async deleteTheme(restaurant: string, id: string): Promise<void> {
    const result = await call.post<DeletePublicMenuThemeResponse>(
      'ury.ury.api.public_menu_admin.delete_public_menu_theme',
      { restaurant, name: id },
    );
    const response = unwrap<DeletePublicMenuThemeResponse>(result);
    if (!response.deleted || response.name !== id) {
      throw new Error('Theme deletion was not confirmed.');
    }
  },

  async saveDraft(
    name: string,
    serialData: string,
    fontTheme: string | null,
    colorTheme: string | null,
  ): Promise<PublicMenuRecord> {
    const result = await call.post<PublicMenuRecord>(
      'ury.ury.api.public_menu_admin.save_public_menu_draft',
      {
        name,
        serial_data: serialData,
        font_theme: fontTheme,
        color_theme: colorTheme,
      },
    );
    return unwrap<PublicMenuRecord>(result);
  },

  async unpublishMenu(name: string): Promise<PublicMenuRecord> {
    const result = await call.post<PublicMenuRecord>(
      'ury.ury.api.public_menu_admin.unpublish_public_menu',
      { name },
    );
    return unwrap<PublicMenuRecord>(result);
  },

  async setActiveMenu(
    name: string,
  ): Promise<{ name: string; active: boolean; enabled: boolean; public_url?: string | null }> {
    const result = await call.post<{
      name: string;
      active: boolean;
      enabled: boolean;
      public_url?: string | null;
    }>('ury.ury.api.public_menu_admin.set_active_public_menu', { name });
    return unwrap<{
      name: string;
      active: boolean;
      enabled: boolean;
      public_url?: string | null;
    }>(result);
  },

  async listBackgroundImages(restaurant: string): Promise<string[]> {
    const result = await call.get<string[]>(
      'ury.ury.api.public_menu_admin.list_public_menu_images',
      { restaurant },
    );
    return unwrap<string[]>(result);
  },

  async revertDraft(name: string): Promise<PublicMenuRecord> {
    const result = await call.post<PublicMenuRecord>(
      'ury.ury.api.public_menu_admin.revert_public_menu_draft',
      { name },
    );
    return unwrap<PublicMenuRecord>(result);
  },
};
