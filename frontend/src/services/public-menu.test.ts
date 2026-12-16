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
