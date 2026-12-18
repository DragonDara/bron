import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PublicMenuProfilePage } from './PublicMenuProfilePage';

const { service, uploadImage, showToast } = vi.hoisted(() => ({
  service: {
    listRestaurants: vi.fn(),
    getProfile: vi.fn(),
    updateProfile: vi.fn(),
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

const profile = {
  name: 'Restaurant 1',
  description: 'A cafe',
  logo: null,
  banner: null,
  slug: 'restaurant-1',
  phone: '+7 700 000 0000',
  whatsapp: null,
  website: null,
  socials: {
    instagram: null,
    facebook: null,
    tiktok: null,
    twitter: null,
  },
  services: {
    dine_in: true,
    takeout: false,
    delivery: true,
  },
  delivery_fee: 250,
  address: {
    address_line1: 'Street 1',
    city: 'Almaty',
  },
  opening_hours: {
    timezone: 'Asia/Almaty',
    days: {
      monday: [{ service: 'All day', opens: '09:00:00', closes: '22:00:00' }],
    },
  },
  currency: 'KZT',
};

function renderPage() {
  return render(
    <MemoryRouter>
      <PublicMenuProfilePage />
    </MemoryRouter>,
  );
}

describe('PublicMenuProfilePage', () => {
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
    service.getProfile.mockResolvedValue(profile);
    service.updateProfile.mockResolvedValue(profile);
  });

  it('loads the profile and submits editable public fields', async () => {
    renderPage();

    expect(await screen.findByDisplayValue('restaurant-1')).toBeInTheDocument();
    expect(screen.getByText('Street 1, Almaty')).toBeInTheDocument();
    expect(screen.getByText('Monday: 09:00:00–22:00:00')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Public slug'), {
      target: { value: 'new-restaurant-slug' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));

    await waitFor(() => {
      expect(service.updateProfile).toHaveBeenCalledWith(
        'Restaurant 1',
        expect.objectContaining({ public_slug: 'new-restaurant-slug' }),
      );
      expect(showToast.success).toHaveBeenCalledWith('Public profile saved.');
    });
  });

  it('uploads a public image and places its file URL in the form', async () => {
    uploadImage.mockResolvedValue('/files/logo.png');
    renderPage();

    const file = new File(['image'], 'logo.png', { type: 'image/png' });
    fireEvent.change(await screen.findByLabelText('Logo'), {
      target: { files: [file] },
    });

    await waitFor(() => {
      expect(uploadImage).toHaveBeenCalledWith(file);
      expect(screen.getByRole('img', { name: 'Logo preview' })).toHaveAttribute(
        'src',
        '/files/logo.png',
      );
    });
  });
});
