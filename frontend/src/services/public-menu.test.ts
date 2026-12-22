import { afterEach, describe, expect, it, vi } from 'vitest';

const { callGet, callPost } = vi.hoisted(() => ({
  callGet: vi.fn(),
  callPost: vi.fn(),
}));

vi.mock('@ury/core', () => ({
  call: {
    get: callGet,
    post: callPost,
  },
}));

import { publicMenuService, uploadPublicMenuImage } from './public-menu';

describe('uploadPublicMenuImage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('lists public sections for the selected restaurant', async () => {
    const sections = [
      {
        name: 'Soups',
        course: 'Soups',
        cover_image: null,
        sort_order: 2,
        item_count: 3,
        translations: { ru: '', kk: '', en: '' },
      },
    ];
    callGet.mockResolvedValue({ message: sections });

    await expect(publicMenuService.listSections('Restaurant 1')).resolves.toEqual(sections);
    expect(callGet).toHaveBeenCalledWith(
      'ury.ury.api.public_menu_admin.list_public_menu_sections',
      { restaurant: 'Restaurant 1' },
    );
  });

  it('sends section edits to the scoped update method', async () => {
    const section = {
      name: 'Soups',
      course: 'Soups',
      cover_image: null,
      sort_order: 2,
      item_count: 3,
      translations: { ru: 'Супы', kk: 'Сорпалар', en: 'Soups' },
    };
    const update = {
      public_cover_image: null,
      public_sort_order: 2,
      translations: section.translations,
    };
    callPost.mockResolvedValue({ message: section });

    await expect(
      publicMenuService.updateSection('Restaurant 1', 'Soups', update),
    ).resolves.toEqual(section);
    expect(callPost).toHaveBeenCalledWith(
      'ury.ury.api.public_menu_admin.update_public_menu_section',
      { restaurant: 'Restaurant 1', course: 'Soups', section: JSON.stringify(update) },
    );
  });

  it('lists translations from the active menu management API', async () => {
    const sources = [
      {
        type: 'item',
        id: 'ITEM-1',
        source_name: 'Tea',
        source_description: '',
        translations: {},
      },
    ];
    callGet.mockResolvedValue({ message: sources });

    await expect(publicMenuService.listTranslations('Restaurant 1')).resolves.toEqual(
      sources,
    );
    expect(callGet).toHaveBeenCalledWith(
      'ury.ury.api.public_menu_translations.list_public_menu_translations',
      { restaurant: 'Restaurant 1' },
    );
  });

  it('sends scoped translation updates and CSV requests', async () => {
    const translation = { name_text: 'Tea', description_text: null };
    const source = {
      type: 'item',
      id: 'ITEM-1',
      source_name: 'Tea',
      source_description: '',
      translations: { ru: { name: 'Чай' } },
    };
    callPost.mockResolvedValueOnce({ message: source });
    await expect(
      publicMenuService.upsertTranslation(
        'Restaurant 1',
        'item',
        'ITEM-1',
        'ru',
        translation,
      ),
    ).resolves.toEqual(source);
    expect(callPost).toHaveBeenCalledWith(
      'ury.ury.api.public_menu_translations.upsert_public_menu_translation',
      {
        restaurant: 'Restaurant 1',
        entity_type: 'item',
        entity_id: 'ITEM-1',
        locale: 'ru',
        translation: JSON.stringify(translation),
      },
    );

    callGet.mockResolvedValue({ message: { file_name: 'menu.csv', csv: 'csv-data' } });
    await expect(
      publicMenuService.exportTranslations('Restaurant 1', 'ru'),
    ).resolves.toEqual({ file_name: 'menu.csv', csv: 'csv-data' });
    expect(callGet).toHaveBeenCalledWith(
      'ury.ury.api.public_menu_translations.export_public_menu_translations',
      { restaurant: 'Restaurant 1', locale: 'ru' },
    );

    const result = {
      success: {
        locale: 'ru',
        count: 1,
        item_count: 1,
        variant_count: 0,
        category_count: 0,
      },
      failed_rows: [],
    };
    callPost.mockResolvedValueOnce({ message: result });
    await expect(
      publicMenuService.importTranslations('Restaurant 1', 'ru', 'csv-data'),
    ).resolves.toEqual(result);
    expect(callPost).toHaveBeenLastCalledWith(
      'ury.ury.api.public_menu_translations.import_public_menu_translations',
      { restaurant: 'Restaurant 1', locale: 'ru', csv_content: 'csv-data' },
    );
  });

  it('uploads an image as a public Frappe file', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ message: { file_url: '/files/logo.png' } }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const file = new File(['image'], 'logo.png', { type: 'image/png' });

    await expect(uploadPublicMenuImage(file)).resolves.toBe('/files/logo.png');

    const request = fetchMock.mock.calls[0][1] as RequestInit;
    expect((request.body as FormData).get('is_private')).toBe('0');
    expect(request.credentials).toBe('include');
  });

  it('rejects invalid files and malformed upload responses', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ message: { file_url: '/private/files/logo.png' } }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const textFile = new File(['text'], 'readme.txt', { type: 'text/plain' });
    const imageFile = new File(['image'], 'logo.png', { type: 'image/png' });

    await expect(uploadPublicMenuImage(textFile)).rejects.toThrow('Choose an image file.');
    await expect(uploadPublicMenuImage(imageFile)).rejects.toThrow(
      'The upload response did not contain a public file URL.',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
