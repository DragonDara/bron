import { afterEach, describe, expect, it, vi } from 'vitest';
import { uploadPublicMenuImage } from './public-menu';

describe('uploadPublicMenuImage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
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
