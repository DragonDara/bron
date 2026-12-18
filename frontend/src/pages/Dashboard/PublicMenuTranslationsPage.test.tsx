import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PublicMenuTranslationsPage } from './PublicMenuTranslationsPage';

const { service, showToast } = vi.hoisted(() => ({
  service: {
    listRestaurants: vi.fn(),
    listTranslations: vi.fn(),
    upsertTranslation: vi.fn(),
    exportTranslations: vi.fn(),
    importTranslations: vi.fn(),
  },
  showToast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('../../context/BranchContext', () => ({
  useBranchContext: () => ({ activeBranchId: 'branch-1' }),
}));

vi.mock('../../services/public-menu', () => ({
  publicMenuService: service,
}));

vi.mock('../../components/common/SearchableSelect', () => ({
  SearchableSelect: ({ value }: { value: string }) => <span>{value}</span>,
}));

vi.mock('@ury/ui', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@ury/ui')>();
  return { ...actual, showToast };
});

describe('PublicMenuTranslationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    service.listRestaurants.mockResolvedValue([
      {
        name: 'Restaurant 1',
        branch: 'branch-1',
        public_menu_enabled: 1,
        public_slug: 'restaurant-1',
      },
    ]);
    service.listTranslations.mockResolvedValue([
      {
        type: 'item',
        id: 'ITEM-1',
        source_name: 'Tea',
        source_description: 'Hot drink',
        translations: {},
      },
      {
        type: 'category',
        id: 'Soups',
        source_name: 'Soups',
        source_description: '',
        translations: {},
      },
    ]);
    service.upsertTranslation.mockImplementation(
      async (_restaurant, type, id, locale, translation) => ({
        type,
        id,
        source_name: 'Tea',
        source_description: 'Hot drink',
        translations: {
          [locale]: {
            name: translation.name_text,
            description: translation.description_text ?? undefined,
          },
        },
      }),
    );
  });

  it('saves translated item fields while keeping sections name-only', async () => {
    render(
      <MemoryRouter>
        <PublicMenuTranslationsPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Tea')).toBeInTheDocument();
    expect(screen.queryByLabelText('Translated description')).toBeInTheDocument();
    const nameInputs = screen.getAllByLabelText('Translated name');
    fireEvent.change(nameInputs[0], { target: { value: 'Чай' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Save translation' })[0]);

    await waitFor(() => {
      expect(service.upsertTranslation).toHaveBeenCalledWith(
        'Restaurant 1',
        'item',
        'ITEM-1',
        'ru',
        { name_text: 'Чай', description_text: null },
      );
      expect(showToast.success).toHaveBeenCalledWith('Translation saved.');
    });

    expect(screen.getAllByLabelText('Translated name')).toHaveLength(2);
  });
});
