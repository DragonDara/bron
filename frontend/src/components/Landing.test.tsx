import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { Landing } from './Landing';

const { useAuthMock } = vi.hoisted(() => ({
  useAuthMock: vi.fn(),
}));

vi.mock('../store/useAuth', () => ({
  useAuth: useAuthMock,
}));

function LocationDisplay() {
  const { pathname } = useLocation();
  return <span data-testid="current-path">{pathname}</span>;
}

describe('Landing', () => {
  beforeEach(() => {
    useAuthMock.mockReset();
  });

  it('sends a dedicated public menu manager to the public menu page', async () => {
    useAuthMock.mockReturnValue({
      isLoading: false,
      isManager: false,
      roles: ['URY Public Menu Manager'],
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="*" element={<LocationDisplay />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByTestId('current-path')).toHaveTextContent(
      '/public-menu'
    );
  });
});
