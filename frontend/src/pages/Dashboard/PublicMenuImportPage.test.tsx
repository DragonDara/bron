import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PublicMenuImportPage } from './PublicMenuImportPage';

const { menuService, importService, showToast } = vi.hoisted(() => ({
  menuService: { listRestaurants: vi.fn() },
  importService: { preview: vi.fn(), commit: vi.fn(), getTemplate: vi.fn(), exportItems: vi.fn() },
  showToast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('../../context/BranchContext', () => ({
  useBranchContext: () => ({ activeBranchId: 'branch-1' }),
}));
vi.mock('../../services/public-menu', () => ({ publicMenuService: menuService }));
vi.mock('../../services/public-menu-import', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/public-menu-import')>();
  return { ...actual, publicMenuImportService: importService };
});
vi.mock('../../components/common/SearchableSelect', () => ({
  SearchableSelect: ({ value }: { value: string }) => <span>{value}</span>,
}));
vi.mock('@ury/ui', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@ury/ui')>();
  return { ...actual, showToast };
});

const SUMMARY = {
  items: 1, variants: 0, create: 1, update: 0, unchanged: 0, new_courses: 0, images_skipped: 0,
};

async function renderAndUpload() {
  render(
    <MemoryRouter>
      <PublicMenuImportPage />
    </MemoryRouter>,
  );
  await screen.findByText('Restaurant 1');
  const file = new File(['name,price\nTea,5'], 'menu.csv', { type: 'text/csv' });
  Object.defineProperty(file, 'text', { value: async () => 'name,price\nTea,5' });
  fireEvent.change(screen.getByTestId('menu-import-file'), { target: { files: [file] } });
}

describe('PublicMenuImportPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    menuService.listRestaurants.mockResolvedValue([
      { name: 'Restaurant 1', branch: 'branch-1', public_menu_enabled: 1, public_slug: 'r1' },
    ]);
  });

  it('shows row errors and does not offer import for an invalid file', async () => {
    importService.preview.mockResolvedValue({
      valid: false,
      source: 'standard',
      row_count: 1,
      errors: [{ row: 2, errors: [{ code: 'invalid_price', message: 'Price is invalid.' }] }],
    });
    await renderAndUpload();

    expect(await screen.findByText(/Price is invalid/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Import menu items' })).toBeNull();
  });

  it('commits a valid preview once', async () => {
    importService.preview.mockResolvedValue({
      valid: true,
      source: 'standard',
      row_count: 1,
      errors: [],
      summary: SUMMARY,
      items: [
        {
          name: 'Tea', external_id: null, item_code: 'Tea', category: null,
          price: 5, variants: [], action: 'create', rows: [2], image: false,
        },
      ],
      truncated: false,
    });
    importService.commit.mockResolvedValue({ source: 'standard', row_count: 1, summary: SUMMARY });
    await renderAndUpload();

    const button = await screen.findByRole('button', { name: 'Import menu items' });
    fireEvent.click(button);
    fireEvent.click(button);

    await waitFor(() => expect(showToast.success).toHaveBeenCalled());
    expect(importService.commit).toHaveBeenCalledTimes(1);
    expect(importService.commit).toHaveBeenCalledWith('Restaurant 1', 'name,price\nTea,5');
  });
});
