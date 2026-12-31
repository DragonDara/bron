import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ProductsDialog } from './ProductsDialog';

const { service } = vi.hoisted(() => ({
  service: { listMenuItems: vi.fn(), updateMenuItems: vi.fn() },
}));

vi.mock('../../services/public-menu', () => ({ publicMenuService: service }));

const soup = {
  item_code: 'SOUP',
  name: 'Tom yum',
  description: '',
  allergens: '',
  course: 'Soups',
  rate: 2000,
  disabled: 0,
  special_dish: 0,
  hide_in_public_menu: 0,
  variants: [],
};
const pizza = {
  ...soup,
  item_code: 'PIZZA',
  name: 'Pizza',
  description: 'Mozzarella',
  course: 'Main',
  rate: 3000,
  hide_in_public_menu: 1,
  variants: [{ item_code: 'PIZZA-L', name: 'Large', rate: 4000 }],
};
const table = {
  can_edit_menu: true,
  can_edit_items: true,
  courses: ['Soups', 'Main'],
  items: [soup, pizza],
};

async function openDialog(result = table) {
  service.listMenuItems.mockResolvedValue(result);
  const onSaved = vi.fn();
  render(<ProductsDialog open restaurant="Cafe" onClose={vi.fn()} onSaved={onSaved} />);
  await screen.findByRole('button', { name: /Tom yum/ });
  return onSaved;
}

describe('ProductsDialog', () => {
  beforeEach(() => vi.clearAllMocks());

  it('saves a price from the list together with edits from the form', async () => {
    service.updateMenuItems.mockResolvedValue(table);
    const onSaved = await openDialog();

    fireEvent.change(screen.getByLabelText('Price: Tom yum'), { target: { value: '2500' } });
    fireEvent.click(screen.getByRole('button', { name: /Pizza/ }));
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Basil' } });
    fireEvent.change(screen.getByLabelText('Price: Large'), { target: { value: '4500' } });
    fireEvent.click(screen.getByRole('switch', { name: 'Show to guests' }));
    expect(screen.getByRole('status')).toHaveTextContent('2 products changed');
    fireEvent.click(screen.getByRole('button', { name: 'Save products' }));
    const confirmation = screen.getByRole('dialog', { name: 'Save these changes?' });
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Save products' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(service.updateMenuItems).toHaveBeenCalledWith('Cafe', [
      { item_code: 'SOUP', rate: 2500 },
      {
        item_code: 'PIZZA',
        description: 'Basil',
        hide_in_public_menu: 0,
        variants: [{ item_code: 'PIZZA-L', rate: 4500 }],
      },
    ]);
  });

  it('lists new names and prices before saving and lets the user go back', async () => {
    await openDialog();
    fireEvent.click(screen.getByRole('button', { name: /Pizza/ }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Margherita' } });
    fireEvent.change(screen.getByLabelText('Price: Large'), { target: { value: '4500' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save products' }));

    const confirmation = screen.getByRole('dialog', { name: 'Save these changes?' });
    expect(within(confirmation).getByRole('region', { name: 'Product names' })).toHaveTextContent(
      'Pizza → Margherita',
    );
    expect(within(confirmation).getByRole('region', { name: 'Prices' })).toHaveTextContent(
      /Pizza · Large.*4,000.* → .*4,500/,
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(confirmation).not.toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('Margherita');
    expect(service.updateMenuItems).not.toHaveBeenCalled();
  });

  it('saves other edits without a confirmation', async () => {
    service.updateMenuItems.mockResolvedValue(table);
    const onSaved = await openDialog();

    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Spicy' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save products' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(service.updateMenuItems).toHaveBeenCalledWith('Cafe', [
      { item_code: 'SOUP', description: 'Spicy' },
    ]);
  });

  it('keeps the price when the field is cleared', async () => {
    await openDialog();
    const price = screen.getByLabelText('Price: Tom yum');

    fireEvent.change(price, { target: { value: '' } });
    expect(price).toHaveValue('');
    fireEvent.blur(price);

    expect(price).toHaveValue('2000');
    expect(screen.getByRole('button', { name: 'Save products' })).toBeDisabled();
  });

  it('filters products and keeps an edited one in place', async () => {
    await openDialog();

    fireEvent.click(screen.getByRole('radio', { name: 'No description 1' }));
    expect(screen.queryByRole('button', { name: /Pizza/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Tom yum/ }));
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Spicy' } });
    expect(
      within(screen.getByRole('region', { name: 'Soups' })).getByText('Spicy'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'Hidden from guests 1' }));
    expect(screen.getByRole('button', { name: /Pizza/ })).toBeInTheDocument();
  });

  it('does not save a product without a name', async () => {
    await openDialog();

    fireEvent.click(screen.getByRole('button', { name: /Tom yum/ }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: ' ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save products' }));

    expect(service.updateMenuItems).not.toHaveBeenCalled();
  });

  it('locks the fields the role cannot edit', async () => {
    await openDialog({ ...table, can_edit_items: false });

    fireEvent.click(screen.getByRole('button', { name: /Tom yum/ }));
    expect(screen.getByLabelText('Description')).toBeDisabled();
    expect(screen.getByLabelText('Price: Tom yum')).toBeEnabled();
    expect(screen.getByText('Some fields are read-only for your role.')).toBeInTheDocument();
  });
});
