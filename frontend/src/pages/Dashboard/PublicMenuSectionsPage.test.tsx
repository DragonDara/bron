import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PublicMenuSectionsPage } from './PublicMenuSectionsPage';

const { service, uploadImage, showToast } = vi.hoisted(() => ({
  service: {
    listRestaurants: vi.fn(),
    listSections: vi.fn(),
    updateSection: vi.fn(),
  },
  uploadImage: vi.fn(),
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
  uploadPublicMenuImage: uploadImage,
}));

vi.mock('@ury/ui', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@ury/ui')>();
  return { ...actual, showToast };
});

const section = {
  name: 'Soup Course',
  course: 'Soup Course',
  cover_image: null,
  sort_order: 2,
  item_count: 3,
  translations: {
    ru: 'Супы',
    kk: 'Сорпалар',
    en: 'Soups',
  },
};

function renderPage() {
  return render(
    <MemoryRouter>
      <PublicMenuSectionsPage />
    </MemoryRouter>,
  );
}

describe('PublicMenuSectionsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    service.listRestaurants.mockResolvedValue([
      {
        name: 'Restaurant 1',
        branch: 'branch-1',
        public_menu_enabled: 1,
      },
    ]);
    service.listSections.mockResolvedValue([section]);
  });

  it('lists active-menu sections and their item counts', async () => {
    renderPage();

    expect(await screen.findByText('Soup Course')).toBeInTheDocument();
    expect(screen.getByText('Item count: 3')).toBeInTheDocument();
    expect(service.listSections).toHaveBeenCalledWith('Restaurant 1');
    expect(screen.getByLabelText('Russian name')).toHaveValue('Супы');
    expect(screen.getByLabelText('Kazakh name')).toHaveValue('Сорпалар');
    expect(screen.getByLabelText('English name')).toHaveValue('Soups');
  });

  it('saves the public order and all section-name translations', async () => {
    const updated = {
      ...section,
      sort_order: 4,
      translations: {
        ru: 'Закуски',
        kk: 'Тіскебасар',
        en: 'Starters',
      },
    };
    service.updateSection.mockResolvedValue(updated);
    renderPage();

    await screen.findByText('Soup Course');
    fireEvent.change(screen.getByLabelText('Public order'), {
      target: { value: '4' },
    });
    fireEvent.change(screen.getByLabelText('Russian name'), {
      target: { value: 'Закуски' },
    });
    fireEvent.change(screen.getByLabelText('Kazakh name'), {
      target: { value: 'Тіскебасар' },
    });
    fireEvent.change(screen.getByLabelText('English name'), {
      target: { value: 'Starters' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save section' }));

    await waitFor(() => {
      expect(service.updateSection).toHaveBeenCalledWith(
        'Restaurant 1',
        'Soup Course',
        {
          public_cover_image: null,
          public_sort_order: 4,
          translations: updated.translations,
        },
      );
    });
    expect(showToast.success).toHaveBeenCalledWith('Menu section saved.');
  });

  it('uploads a public cover image for the selected section', async () => {
    uploadImage.mockResolvedValue('/files/soups.png');
    renderPage();

    await screen.findByText('Soup Course');
    fireEvent.change(screen.getByLabelText('Section cover'), {
      target: {
        files: [new File(['image'], 'soups.png', { type: 'image/png' })],
      },
    });

    expect(await screen.findByAltText('Section cover preview')).toHaveAttribute(
      'src',
      '/files/soups.png',
    );
    expect(uploadImage).toHaveBeenCalledTimes(1);
  });
});
