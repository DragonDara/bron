import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ItemAvailability } from '../lib/availability-api';

vi.mock('@ury/core', () => ({
  formatCurrency: (amount: number) => `Rs. ${amount}`,
  call: { get: vi.fn(), post: vi.fn() },
}));

vi.mock('../i18n', () => ({
  t: (key: string, params?: Record<string, string | number>) => ({
    'availability.available': 'Available',
    'availability.unavailable': 'Unavailable',
    'availability.not_available_today': 'Not available today',
    'availability.sold_out': 'Sold out',
    'availability.temporarily_unavailable': 'Temporarily unavailable',
    'availability.currently_unavailable': 'Currently unavailable',
    'availability.left': `${params?.count} left`,
  })[key] ?? key,
}));

import MenuCard from './MenuCard';

const baseProps = {
  id: '1',
  name: 'Chicken Biryani',
  price: 250,
  item_image: null,
  course: 'Main Course',
  item: 'ITEM-BIRYANI',
};

describe('MenuCard availability gating', () => {
  it('stays clickable and shows no badge for a sellable item', async () => {
    const onClick = vi.fn();

    render(
      <MenuCard
        {...baseProps}
        onClick={onClick}
        availability={{ sellable: true, available_qty: 5, reason_code: 'AVAILABLE' } as ItemAvailability}
      />,
    );

    expect(screen.queryByText(/sold out|not available|unavailable/i)).not.toBeInTheDocument();

    await userEvent.click(screen.getByText('Chicken Biryani'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('disables the card and shows the reason message for a PLAN_EXHAUSTED item', async () => {
    const onClick = vi.fn();

    render(
      <MenuCard
        {...baseProps}
        onClick={onClick}
        availability={{ sellable: false, available_qty: 0, reason_code: 'PLAN_EXHAUSTED' } as ItemAvailability}
      />,
    );

    expect(screen.getByText('Sold out')).toBeInTheDocument();

    await userEvent.click(screen.getByText('Chicken Biryani'));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('shows the localized daily availability reason', async () => {
    render(
      <MenuCard
        {...baseProps}
        availability={{
          item_code: 'ITEM-BIRYANI',
          sellable: false,
          available_qty: 0,
          reason_code: 'NOT_PRODUCED',
        } as ItemAvailability}
      />,
    );

    expect(screen.getByText('Not available today')).toBeInTheDocument();
  });
});

describe('MenuCard image gating', () => {
  it('renders the item image when showImage is true and item_image is provided', () => {
    render(
      <MenuCard
        {...baseProps}
        item_image="https://example.com/biryani.jpg"
        showImage={true}
      />
    );

    expect(screen.getByRole('img', { name: 'Chicken Biryani' })).toBeInTheDocument();
  });

  it('falls back to initials when showImage is false even if item_image is provided', () => {
    render(
      <MenuCard
        {...baseProps}
        item_image="https://example.com/biryani.jpg"
        showImage={false}
      />
    );

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText('CH')).toBeInTheDocument();
  });
});
