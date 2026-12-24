import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { PublicMenuEditorPage } from './PublicMenuEditorPage';

const { service, showToast } = vi.hoisted(() => ({
  service: {
    getEditorPayload: vi.fn(),
    listMenus: vi.fn(),
    saveDraft: vi.fn(),
    saveTheme: vi.fn(),
    deleteTheme: vi.fn(),
    publishMenu: vi.fn(),
    setActiveMenu: vi.fn(),
    revertDraft: vi.fn(),
    unpublishMenu: vi.fn(),
    renameMenu: vi.fn(),
    listBackgroundImages: vi.fn().mockResolvedValue([]),
  },
  showToast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('../../services/public-menu', () => ({
  publicMenuService: service,
  uploadPublicMenuImage: vi.fn(),
  resizeImage: vi.fn(),
}));

vi.mock('@ury/ui', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@ury/ui')>();
  return { ...actual, showToast };
});

const editorResponse = {
  menu: {
    name: 'PUBLIC-MENU-1',
    title: 'Lunch',
    status: 'Draft' as const,
    snapshot_version: 2,
    font_theme: null,
    color_theme: null,
    modified: '2026-01-01 12:00:00',
  },
  payload: {
    restaurant: {
      name: 'Restaurant',
      slug: 'restaurant',
      description: null,
      logo: null,
      banner: null,
      phone: null,
      address: {},
      currency: null,
    },
    layout: { title: 'Lunch', version: 2, nodes: {} },
    catalog: { courses: [], items: [] },
  },
  themes: [],
  public_url: null,
};

function renderEditor() {
  return render(
    <MemoryRouter initialEntries={['/public-menu/editor/PUBLIC-MENU-1']}>
      <Routes>
        <Route path="/public-menu/editor/:name" element={<PublicMenuEditorPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('PublicMenuEditorPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    localStorage.setItem('ury-menu-editor-tour', 'done');
    service.listMenus.mockResolvedValue([]);
    service.getEditorPayload.mockResolvedValue(editorResponse);
    service.saveTheme.mockResolvedValue({
      id: 'FONT-THEME-1',
      name: 'SERIF',
      type: 'FONT',
      editable: true,
      value: { fontDisplay: 'Georgia', fontText: 'Arial' },
    });
    service.saveDraft.mockResolvedValue({
      name: 'PUBLIC-MENU-1',
      title: 'Lunch',
      status: 'Draft',
      modified: '2026-01-01 12:01:00',
      is_active: false,
    });
    service.publishMenu.mockResolvedValue({
      name: 'PUBLIC-MENU-1',
      title: 'Lunch',
      status: 'Published',
      is_active: false,
    });
    service.setActiveMenu.mockResolvedValue({
      name: 'PUBLIC-MENU-1',
      active: true,
      enabled: true,
      public_url: 'https://restaurant.example',
    });
    service.revertDraft.mockResolvedValue({ name: 'PUBLIC-MENU-1' });
  });

  it('walks first-time editors through the tour once', async () => {
    localStorage.clear();
    renderEditor();

    const tour = await screen.findByRole('dialog', { name: 'Editor tour' });
    expect(within(tour).getByRole('heading')).toHaveTextContent(
      'Categories and products',
    );
    fireEvent.click(within(tour).getByRole('button', { name: 'Next' }));
    expect(within(tour).getByRole('heading')).toHaveTextContent('Elements');
    fireEvent.click(within(tour).getByRole('button', { name: 'Skip' }));

    expect(screen.queryByRole('dialog', { name: 'Editor tour' })).not.toBeInTheDocument();
    expect(localStorage.getItem('ury-menu-editor-tour')).toBe('done');
    fireEvent.click(screen.getByRole('button', { name: 'Show tour' }));
    expect(screen.getByRole('dialog', { name: 'Editor tour' })).toBeInTheDocument();
  });

  it('confirms block removal on phones and folds side panels away', async () => {
    const matchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as never;
    try {
      renderEditor();
      await screen.findByRole('heading', { name: 'Menu layout' });

      fireEvent.click(screen.getByRole('button', { name: 'Heading' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Remove block' }));
      expect(screen.getByText('Delete block?')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
      await waitFor(() =>
        expect(screen.queryByRole('button', { name: 'Remove block' })).not.toBeInTheDocument(),
      );

      const panel = screen.getByRole('separator', { name: 'Menu content' });
      fireEvent.click(screen.getByRole('button', { name: 'Hide menu panel' }));
      expect(panel).toHaveAttribute('aria-valuenow', '0');
      fireEvent.keyDown(panel, { key: 'ArrowRight' });
      expect(panel).toHaveAttribute('aria-valuenow', '272');
    } finally {
      window.matchMedia = matchMedia;
    }
  });

  it('keeps edits made during a save marked as unsaved', async () => {
    let finishSave: (value: unknown) => void = () => undefined;
    service.saveDraft.mockReturnValue(
      new Promise((resolve) => {
        finishSave = resolve;
      }),
    );
    renderEditor();
    await screen.findByRole('heading', { name: 'Menu layout' });

    fireEvent.click(screen.getByRole('button', { name: 'Heading' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    fireEvent.click(screen.getByRole('button', { name: 'Text' }));
    await act(async () => {
      finishSave({ name: 'PUBLIC-MENU-1', title: 'Lunch', status: 'Draft' });
    });

    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
  });

  it('duplicates a menu section together with its categories', async () => {
    service.getEditorPayload.mockResolvedValue({
      ...editorResponse,
      payload: {
        ...editorResponse.payload,
        catalog: {
          courses: [
            { name: 'Dinner', course: 'Dinner', icon: null, cover_image: null, sort_order: 0 },
          ],
          items: [],
        },
      },
    });
    renderEditor();
    await screen.findByRole('heading', { name: 'Menu layout' });

    fireEvent.click(screen.getByRole('button', { name: 'Menu section' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Add Dinner' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Select parent' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Duplicate block' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));

    await waitFor(() => expect(service.saveDraft).toHaveBeenCalled());
    const layout = JSON.parse(service.saveDraft.mock.calls[0][1]) as Record<
      string,
      { type: { resolvedName: string }; isCanvas: boolean; nodes: string[]; parent: string }
    >;
    const sections = Object.entries(layout).filter(
      ([, value]) => value.type.resolvedName === 'MenuSectionBlock',
    );
    expect(sections).toHaveLength(2);
    for (const [id, section] of sections) {
      expect(section.isCanvas).toBe(true);
      expect(section.nodes).toHaveLength(1);
      expect(layout[section.nodes[0]].parent).toBe(id);
    }
    expect(new Set(sections.map(([, section]) => section.nodes[0])).size).toBe(2);
  });

  it('saves unsaved changes and makes the menu live with one publish click', async () => {
    renderEditor();

    expect(await screen.findByRole('heading', { name: 'Menu layout' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Heading' }));
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await waitFor(() => {
      expect(service.setActiveMenu).toHaveBeenCalledWith('PUBLIC-MENU-1');
    });
    expect(service.publishMenu).toHaveBeenCalledWith('PUBLIC-MENU-1');
    expect(service.saveDraft).toHaveBeenCalledTimes(1);
    const [menuName, serialData, fontTheme, colorTheme] =
      service.saveDraft.mock.calls[0];
    expect(menuName).toBe('PUBLIC-MENU-1');
    expect(JSON.parse(serialData).ROOT).toBeDefined();
    expect(fontTheme).toBeNull();
    expect(colorTheme).toBeNull();
    expect(
      await screen.findByRole('button', { name: 'Publish changes' }),
    ).toBeDisabled();
  });

  it('autosaves the draft after a quiet period', async () => {
    renderEditor();
    await screen.findByRole('heading', { name: 'Menu layout' });
    vi.useFakeTimers();
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Heading' }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000);
      });
    } finally {
      vi.useRealTimers();
    }

    expect(service.saveDraft).toHaveBeenCalledTimes(1);
    expect(showToast.success).not.toHaveBeenCalled();
  });

  it('reverts unpublished changes to the live menu', async () => {
    service.getEditorPayload.mockResolvedValue({
      ...editorResponse,
      menu: {
        ...editorResponse.menu,
        status: 'Published',
        is_active: true,
        has_unpublished_changes: true,
      },
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderEditor();
    await screen.findByRole('heading', { name: 'Menu layout' });

    fireEvent.click(screen.getByRole('button', { name: 'Revert changes' }));

    await waitFor(() => expect(service.revertDraft).toHaveBeenCalledWith('PUBLIC-MENU-1'));
    await waitFor(() => expect(service.getEditorPayload).toHaveBeenCalledTimes(2));
  });

  it('creates a restaurant-scoped theme and marks the draft dirty', async () => {
    renderEditor();

    await screen.findByRole('heading', { name: 'Menu layout' });
    fireEvent.click(screen.getByRole('button', { name: 'New font theme' }));
    fireEvent.change(screen.getByLabelText('Theme name'), {
      target: { value: 'SERIF' },
    });
    fireEvent.change(screen.getByLabelText('Heading font'), {
      target: { value: 'Georgia' },
    });
    fireEvent.change(screen.getByLabelText('Body font'), {
      target: { value: 'Arial' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save theme' }));

    await waitFor(() => {
      expect(service.saveTheme).toHaveBeenCalledWith('Restaurant', {
        id: undefined,
        name: 'SERIF',
        type: 'FONT',
        value: { fontDisplay: 'Georgia', fontText: 'Arial' },
      });
    });
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
  });

  it('undoes and redoes block insertion from the floating bar', async () => {
    renderEditor();
    await screen.findByRole('heading', { name: 'Menu layout' });
    const undo = screen.getByRole('button', { name: 'Undo' });
    const redo = screen.getByRole('button', { name: 'Redo' });
    expect(undo).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Heading' }));
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    await waitFor(() => expect(undo).toBeEnabled());

    fireEvent.click(undo);
    await waitFor(() => {
      expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
    });
    expect(redo).toBeEnabled();

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true, shiftKey: true });
    await waitFor(() => {
      expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    });
  });

  it('restyles blocks when another color theme is picked', async () => {
    service.getEditorPayload.mockResolvedValue({
      ...editorResponse,
      payload: {
        ...editorResponse.payload,
        layout: {
          title: 'Lunch',
          version: 2,
          nodes: {
            ROOT: {
              type: { resolvedName: 'ContainerBlock' },
              isCanvas: true,
              props: { backgroundColor: '#000000', backgroundImage: 'leaf.svg' },
              displayName: 'ContainerBlock',
              custom: {},
              hidden: false,
              nodes: ['category'],
              linkedNodes: {},
            },
            category: {
              type: { resolvedName: 'CategoryBlock' },
              isCanvas: false,
              props: { course: 'Dinner', categoryColor: '#ff0000', categoryFontSize: 24 },
              displayName: 'CategoryBlock',
              custom: {},
              hidden: false,
              nodes: [],
              linkedNodes: {},
              parent: 'ROOT',
            },
          },
        },
      },
      themes: [
        {
          id: 'COLOR-1',
          name: 'Terra',
          type: 'COLOR',
          editable: false,
          value: { surfaceColor: '#fff8f6' },
        },
      ],
    });
    renderEditor();
    await screen.findByRole('heading', { name: 'Menu layout' });

    fireEvent.click(screen.getByRole('button', { name: 'Colors: Default' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Terra' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));

    await waitFor(() => expect(service.saveDraft).toHaveBeenCalledTimes(1));
    const nodes = JSON.parse(service.saveDraft.mock.calls[0][1]);
    expect(nodes.ROOT.props).toEqual({ backgroundImage: 'leaf.svg' });
    expect(nodes.category.props).toEqual({ course: 'Dinner', categoryFontSize: 24 });
  });

  it('applies a category style to every category', async () => {
    const categoryNode = (course: string, props: Record<string, unknown>) => ({
      type: { resolvedName: 'CategoryBlock' },
      isCanvas: false,
      props: { course, ...props },
      displayName: 'CategoryBlock',
      custom: {},
      hidden: false,
      nodes: [],
      linkedNodes: {},
      parent: 'ROOT',
    });
    service.getEditorPayload.mockResolvedValue({
      ...editorResponse,
      payload: {
        ...editorResponse.payload,
        layout: {
          title: 'Lunch',
          version: 2,
          nodes: {
            ROOT: {
              type: { resolvedName: 'ContainerBlock' },
              isCanvas: true,
              props: {},
              displayName: 'ContainerBlock',
              custom: {},
              hidden: false,
              nodes: ['first', 'second'],
              linkedNodes: {},
            },
            first: categoryNode('Dinner', {}),
            second: categoryNode('Drinks', { itemFontSize: 30 }),
          },
        },
      },
    });
    renderEditor();
    await screen.findByRole('heading', { name: 'Menu layout' });

    await waitFor(() =>
      expect(document.querySelector('[data-menu-block="CategoryBlock"]')).not.toBeNull(),
    );
    fireEvent.mouseDown(document.querySelector('[data-menu-block="CategoryBlock"]') as Element);
    const settings = await screen.findByRole('region', { name: 'Block settings' });
    await within(settings).findByRole('button', { name: 'Apply to all categories' });
    fireEvent.change(within(settings).getAllByLabelText('Size')[0], {
      target: { value: '30' },
    });
    fireEvent.click(
      within(settings).getByRole('button', { name: 'Apply to all categories' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));

    await waitFor(() => expect(service.saveDraft).toHaveBeenCalledTimes(1));
    const nodes = JSON.parse(service.saveDraft.mock.calls[0][1]);
    expect(nodes.second.props).toEqual({ course: 'Drinks', categoryFontSize: 30 });
  });

  it('switches the canvas between mobile and desktop frames', async () => {
    renderEditor();
    await screen.findByRole('heading', { name: 'Menu layout' });
    const frame = screen.getByTestId('menu-device-frame');
    expect(frame).toHaveAttribute('data-device', 'mobile');

    fireEvent.click(screen.getByRole('button', { name: 'Desktop' }));
    expect(frame).toHaveAttribute('data-device', 'desktop');
    expect(screen.getByRole('button', { name: 'Desktop' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('shows selected block settings in the right design panel', async () => {
    renderEditor();
    await screen.findByRole('heading', { name: 'Menu layout' });
    const design = screen.getByRole('complementary', { name: 'Design' });
    expect(within(design).getByText('Select a component to edit.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Heading' }));

    const settings = await within(design).findByRole('region', {
      name: 'Block settings',
    });
    expect(within(settings).getByLabelText('Text')).toBeInTheDocument();
    expect(
      within(screen.getByRole('complementary', { name: 'Menu content' })).queryByRole(
        'region',
        { name: 'Block settings' },
      ),
    ).not.toBeInTheDocument();
  });
});
