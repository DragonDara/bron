import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PublicMenuPage } from './PublicMenuPage';

const { service, showToast } = vi.hoisted(() => ({
  service: {
    listRestaurants: vi.fn(),
    listMenus: vi.fn(),
    createMenu: vi.fn(),
    renameMenu: vi.fn(),
    duplicateMenu: vi.fn(),
    deleteMenu: vi.fn(),
    publishMenu: vi.fn(),
    unpublishMenu: vi.fn(),
    setActiveMenu: vi.fn(),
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

describe('PublicMenuPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    service.listRestaurants.mockResolvedValue([
      {
        name: 'Restaurant 1',
        branch: 'branch-1',
        public_menu_enabled: 1,
        public_slug: 'restaurant-1',
      },
    ]);
    service.listMenus.mockResolvedValue([
      {
        name: 'PUBLIC-MENU-1',
        title: 'Lunch',
        status: 'Draft',
        is_active: false,
      },
    ]);
    service.createMenu.mockResolvedValue({});
    service.publishMenu.mockResolvedValue({});
  });

  it('loads restaurant menus and sends publish actions to the service', async () => {
    render(
      <MemoryRouter>
        <PublicMenuPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Lunch')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Menu sections' })).toHaveAttribute(
      'href',
      '/public-menu/sections',
    );
    expect(screen.getByRole('link', { name: 'Menu translations' })).toHaveAttribute(
      'href',
      '/public-menu/translations',
    );
    expect(screen.getByRole('link', { name: 'Edit menu layout' })).toHaveAttribute(
      'href',
      '/public-menu/editor/PUBLIC-MENU-1',
    );
    expect(screen.getByRole('link', { name: 'Preview' })).toHaveAttribute(
      'href',
      '/public-menu/preview/PUBLIC-MENU-1',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));

    await waitFor(() => {
      expect(service.publishMenu).toHaveBeenCalledWith('PUBLIC-MENU-1');
      expect(showToast.success).toHaveBeenCalledWith('Public menu published.');
    });
    // One click makes it the live menu and refreshes the public URL.
    expect(service.setActiveMenu).toHaveBeenCalledWith('PUBLIC-MENU-1');
    expect(service.listRestaurants).toHaveBeenCalledTimes(2);
  });

  it('links to the live menu on the public site', async () => {
    service.listRestaurants.mockResolvedValue([
      {
        name: 'Restaurant 1',
        branch: 'branch-1',
        public_menu_enabled: 1,
        public_slug: 'restaurant-1',
        public_url: 'https://restaurant-1.example',
      },
    ]);
    render(
      <MemoryRouter>
        <PublicMenuPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('link', { name: 'Open on site' })).toHaveAttribute(
      'href',
      'https://restaurant-1.example',
    );
  });

  it('does not offer publishing for a menu without a saved layout', async () => {
    service.listMenus.mockResolvedValue([
      {
        name: 'PUBLIC-MENU-1',
        title: 'Lunch',
        status: 'Draft',
        is_active: false,
        has_layout: false,
      },
    ]);
    render(
      <MemoryRouter>
        <PublicMenuPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Lunch')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled();
  });

  it('creates a menu for the selected restaurant', async () => {
    render(
      <MemoryRouter>
        <PublicMenuPage />
      </MemoryRouter>,
    );

    fireEvent.change(await screen.findByLabelText('New menu'), {
      target: { value: 'Dinner' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => {
      expect(service.createMenu).toHaveBeenCalledWith('Restaurant 1', 'Dinner');
      expect(showToast.success).toHaveBeenCalledWith('Public menu created.');
    });
  });

  it('localizes menu actions and confirmation copy in Russian', async () => {
    localStorage.setItem('ury_language', 'ru');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

    render(
      <MemoryRouter>
        <PublicMenuPage />
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole('heading', { name: 'QR Menu' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Профиль QR Menu' }),
    ).toBeInTheDocument();
    fireEvent.change(await screen.findByLabelText('Новое меню'), {
      target: { value: 'Ужин' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Создать' }));

    await waitFor(() => {
      expect(service.createMenu).toHaveBeenCalledWith('Restaurant 1', 'Ужин');
      expect(showToast.success).toHaveBeenCalledWith('QR-меню создано.');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Удалить «Lunch»' }));
    expect(confirm).toHaveBeenCalledWith(
      'Удалить «Lunch»? Это действие нельзя отменить.',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Создать копию «Lunch»' }));
    await waitFor(() => {
      expect(service.duplicateMenu).toHaveBeenCalledWith(
        'PUBLIC-MENU-1',
        'Lunch (копия)',
      );
      expect(showToast.success).toHaveBeenCalledWith('Копия QR-меню создана.');
    });
    confirm.mockRestore();
  });
});
