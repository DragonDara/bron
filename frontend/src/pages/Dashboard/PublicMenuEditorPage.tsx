import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, CircleHelp, Eye, Pencil, QrCode, RotateCcw, Table2 } from 'lucide-react';
import {
  MenuEditor,
  type MenuEditorTopBarControls,
} from '@ury/menu-blocks/editor';
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  Spinner,
  showToast,
} from '@ury/ui';
import { useNavigate, useParams } from 'react-router-dom';
import { ProductsDialog } from '../../components/public-menu/ProductsDialog';
import { PublicMenuQrDialog } from '../../components/public-menu/PublicMenuQrDialog';
import {
  publicMenuService,
  resizeImage,
  uploadPublicMenuImage,
  type PublicMenuEditorResponse,
  type PublicMenuRecord,
} from '../../services/public-menu';
import type { PublicMenuEditorThemeInput } from '@ury/menu-blocks/editor';
import { translate } from '../../i18n/translate';
import { getManagementLocale } from '../../i18n/language';

const AUTOSAVE_DELAY_MS = 10_000;
const TOUR_STORAGE_KEY = 'ury-menu-editor-tour';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

const RELATIVE_UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 31_536_000],
  ['month', 2_592_000],
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
];

/** "5 minutes ago" for the moment the live menu was published. */
function timeAgo(timestamp: number): string {
  const seconds = Math.round((timestamp - Date.now()) / 1000);
  const format = new Intl.RelativeTimeFormat(getManagementLocale(), {
    numeric: 'auto',
  });
  const unit = RELATIVE_UNITS.find(([, size]) => Math.abs(seconds) >= size);
  return unit
    ? format.format(Math.round(seconds / unit[1]), unit[0])
    : format.format(0, 'second');
}

export function PublicMenuEditorPage() {
  const { name = '' } = useParams();
  const navigate = useNavigate();
  const [editorData, setEditorData] = useState<PublicMenuEditorResponse | null>(null);
  const [fontTheme, setFontTheme] = useState<string | null>(null);
  const [colorTheme, setColorTheme] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [hasSavedLayout, setHasSavedLayout] = useState(false);
  const [error, setError] = useState('');
  const [menus, setMenus] = useState<PublicMenuRecord[]>([]);
  const [qrOpen, setQrOpen] = useState(false);
  const [renameTitle, setRenameTitle] = useState<string | null>(null);
  const [gridOpen, setGridOpen] = useState(false);
  const [gridChanged, setGridChanged] = useState(false);
  const [revision, setRevision] = useState(0);
  const [publishedAt, setPublishedAt] = useState<number | null>(null);
  const request = useRef(0);
  const restaurantName = editorData?.payload.restaurant.name;

  useEffect(() => {
    if (!restaurantName) return;
    let active = true;
    // The switcher is a convenience; a failed list keeps the current menu only.
    publicMenuService
      .listMenus(restaurantName)
      .then((result) => {
        if (active) setMenus(result);
      })
      .catch(() => {
        if (active) setMenus([]);
      });
    return () => {
      active = false;
    };
  }, [restaurantName]);

  useEffect(() => {
    const requestId = ++request.current;
    setLoading(true);
    setError('');
    void publicMenuService
      .getEditorPayload(name)
      .then((result) => {
        if (requestId !== request.current) return;
        setEditorData(result);
        setFontTheme(result.menu.font_theme);
        setColorTheme(result.menu.color_theme);
        setHasSavedLayout(Object.keys(result.payload.layout.nodes ?? {}).length > 0);
        setIsDirty(false);
        const age = result.menu.published_ago_seconds;
        setPublishedAt(typeof age === 'number' ? Date.now() - age * 1000 : null);
      })
      .catch((loadError: unknown) => {
        if (requestId === request.current) {
          setError(errorMessage(loadError, translate('Failed to load menu editor.')));
        }
      })
      .finally(() => {
        if (requestId === request.current) setLoading(false);
      });

    return () => {
      request.current += 1;
    };
  }, [name, revision]);

  useEffect(() => {
    if (!isDirty) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    if (!isDirty) return;
    const guardInternalNavigation = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>('a[href]');
      if (!link || link.target || link.hasAttribute('download')) return;

      const destination = new URL(link.href, window.location.href);
      if (
        destination.origin !== window.location.origin ||
        (destination.pathname === window.location.pathname &&
          destination.search === window.location.search)
      ) {
        return;
      }

      event.preventDefault();
      event.stopImmediatePropagation();
      if (
        window.confirm(
          translate('You have unsaved changes. Leave without saving?'),
        )
      ) {
        navigate(`${destination.pathname}${destination.search}${destination.hash}`);
      }
    };

    document.addEventListener('click', guardInternalNavigation, true);
    return () =>
      document.removeEventListener('click', guardInternalNavigation, true);
  }, [isDirty, navigate]);

  const updateMenu = useCallback(
    (changes: Partial<PublicMenuEditorResponse['menu']>, publicUrl?: string | null) => {
      setEditorData((current) =>
        current
          ? {
              ...current,
              public_url: publicUrl === undefined ? current.public_url : publicUrl,
              menu: { ...current.menu, ...changes },
            }
          : current,
      );
    },
    [],
  );

  const handleSave = useCallback(
    async (serialData: string, options?: { auto: boolean }): Promise<boolean> => {
      if (!name || !editorData) return false;
      setSaving(true);
      try {
        const saved = await publicMenuService.saveDraft(
          name,
          serialData,
          fontTheme,
          colorTheme,
        );
        updateMenu({
          status: saved.status,
          has_unpublished_changes: saved.has_unpublished_changes,
          ...(saved.modified ? { modified: saved.modified } : {}),
        });
        setIsDirty(false);
        setHasSavedLayout(true);
        if (!options?.auto) showToast.success(translate('Draft layout saved.'));
        return true;
      } catch (saveError) {
        showToast.error(
          errorMessage(saveError, translate('Failed to save menu draft.')),
        );
        return false;
      } finally {
        setSaving(false);
      }
    },
    [colorTheme, editorData, fontTheme, name, updateMenu],
  );

  const uploadBackground = useCallback(
    async (file: File) => {
      if (!restaurantName) throw new Error(translate('Restaurant is required.'));
      return uploadPublicMenuImage(await resizeImage(file), {
        doctype: 'URY Restaurant',
        docname: restaurantName,
        fieldname: 'public_menu_background',
      });
    },
    [restaurantName],
  );
  const listBackgrounds = useCallback(
    async () =>
      restaurantName ? publicMenuService.listBackgroundImages(restaurantName) : [],
    [restaurantName],
  );

  const changeTheme = useCallback(
    (type: 'FONT' | 'COLOR', value: string | null) => {
      if (type === 'FONT') setFontTheme(value);
      else setColorTheme(value);
      setIsDirty(true);
    },
    [],
  );

  const saveTheme = useCallback(
    async (theme: PublicMenuEditorThemeInput): Promise<boolean> => {
      if (!editorData) return false;
      try {
        const savedTheme = await publicMenuService.saveTheme(
          editorData.payload.restaurant.name,
          theme,
        );
        setEditorData((current) =>
          current
            ? {
                ...current,
                themes: [
                  ...current.themes.filter((item) => item.id !== savedTheme.id),
                  savedTheme,
                ],
              }
            : current,
        );
        changeTheme(savedTheme.type, savedTheme.name);
        showToast.success(translate('Theme saved.'));
        return true;
      } catch (saveError) {
        showToast.error(
          errorMessage(saveError, translate('Failed to save theme.')),
        );
        return false;
      }
    },
    [changeTheme, editorData],
  );

  const deleteTheme = useCallback(
    async (id: string): Promise<boolean> => {
      if (!editorData) return false;
      try {
        await publicMenuService.deleteTheme(
          editorData.payload.restaurant.name,
          id,
        );
        const removedTheme = editorData.themes.find((theme) => theme.id === id);
        setEditorData((current) =>
          current
            ? {
                ...current,
                themes: current.themes.filter((theme) => theme.id !== id),
              }
            : current,
        );
        if (removedTheme?.type === 'FONT' && fontTheme === removedTheme.name) {
          setFontTheme(null);
        }
        if (removedTheme?.type === 'COLOR' && colorTheme === removedTheme.name) {
          setColorTheme(null);
        }
        showToast.success(translate('Theme deleted.'));
        return true;
      } catch (deleteError) {
        showToast.error(
          errorMessage(deleteError, translate('Failed to delete theme.')),
        );
        return false;
      }
    },
    [colorTheme, editorData, fontTheme],
  );

  const navigateAway = (path: string) => {
    if (
      isDirty &&
      !window.confirm(
        translate('You have unsaved changes. Leave without saving?'),
      )
    ) {
      return;
    }
    navigate(path);
  };

  const publish = async (save: () => Promise<boolean>) => {
    if (!name || !editorData) return;

    setPublishing(true);
    try {
      if ((isDirty || !hasSavedLayout) && !(await save())) return;
      const published = await publicMenuService.publishMenu(name);
      updateMenu({ status: published.status, has_unpublished_changes: false });
      setPublishedAt(Date.now());
      // Publishing makes this the menu guests see, as in Biztro.
      const activated = await publicMenuService.setActiveMenu(name);
      updateMenu({ is_active: activated.active }, activated.public_url);
      showToast.success(translate('Public menu published.'));
    } catch (publishError) {
      showToast.error(
        errorMessage(publishError, translate('Failed to publish menu.')),
      );
    } finally {
      setPublishing(false);
    }
  };

  const revert = async () => {
    if (
      !window.confirm(
        translate('Discard changes and return to the published menu?'),
      )
    ) {
      return;
    }
    try {
      await publicMenuService.revertDraft(name);
      setIsDirty(false);
      setRevision((current) => current + 1);
      showToast.success(translate('Draft reverted to the published menu.'));
    } catch (revertError) {
      showToast.error(
        errorMessage(revertError, translate('Failed to revert the draft.')),
      );
    }
  };

  const unpublish = async () => {
    if (!window.confirm(translate('Guests will stop seeing this menu. Unpublish it?'))) {
      return;
    }
    try {
      await publicMenuService.unpublishMenu(name);
      updateMenu(
        { status: 'Draft', is_active: false, has_unpublished_changes: false },
        null,
      );
      setPublishedAt(null);
      showToast.success(translate('Public menu unpublished.'));
    } catch (unpublishError) {
      showToast.error(
        errorMessage(unpublishError, translate('Failed to update public menu.')),
      );
    }
  };

  const rename = async () => {
    const title = renameTitle?.trim();
    if (!title) return;
    try {
      const renamed = await publicMenuService.renameMenu(name, title);
      updateMenu({ title: renamed.title });
      setMenus((current) =>
        current.map((menu) =>
          menu.name === name ? { ...menu, title: renamed.title } : menu,
        ),
      );
      setRenameTitle(null);
      showToast.success(translate('Public menu renamed.'));
    } catch (renameError) {
      showToast.error(
        errorMessage(renameError, translate('Failed to update public menu.')),
      );
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <Spinner />
      </div>
    );
  }
  if (error || !editorData) {
    return (
      <div className="flex h-screen items-center justify-center bg-background p-4">
        <Card className="p-6">
          <p role="alert" className="text-sm text-destructive">
            {error || translate('Menu editor data is unavailable.')}
          </p>
          <Button className="mt-4" variant="outline" onClick={() => navigate('/public-menu')}>
            {translate('Back to public menus')}
          </Button>
        </Card>
      </div>
    );
  }

  const menuOptions = menus.some((menu) => menu.name === name)
    ? menus
    : [
        {
          name,
          title: editorData.menu.title,
          status: editorData.menu.status,
          is_active: false,
        },
        ...menus,
      ];
  const published = editorData.menu.status === 'Published';
  const live = published && editorData.menu.is_active === true;
  const unpublishedChanges =
    published && (isDirty || editorData.menu.has_unpublished_changes === true);

  const renderTopBar = ({
    save,
    saving: savingDraft,
    showTour,
  }: MenuEditorTopBarControls) => (
    <header className="flex flex-wrap items-center gap-2 border-b border-border bg-card px-3 py-2">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => navigateAway('/public-menu')}
      >
        <ArrowLeft aria-hidden className="size-4" />
        {translate('Back')}
      </Button>
      <span aria-hidden className="h-6 w-px bg-border" />
      <h1 className="sr-only">{editorData.menu.title}</h1>
      <Select
        size="sm"
        aria-label={translate('Switch menu')}
        className="w-56 max-w-full"
        value={name}
        onChange={(event) => {
          const next = event.target.value;
          if (next && next !== name) {
            navigateAway(`/public-menu/editor/${encodeURIComponent(next)}`);
          }
        }}
      >
        {menuOptions.map((menu) => (
          <option key={menu.name} value={menu.name}>
            {menu.title}
          </option>
        ))}
      </Select>
      <Button
        variant="ghost"
        size="icon"
        className="size-8"
        aria-label={translate('Rename menu')}
        title={translate('Rename menu')}
        onClick={() => setRenameTitle(editorData.menu.title)}
      >
        <Pencil aria-hidden className="size-4" />
      </Button>
      <Badge variant={published ? 'success' : 'secondary'}>
        {translate(editorData.menu.status)}
      </Badge>
      {published && publishedAt !== null && (
        <span className="text-xs text-muted-foreground">
          {translate('Published {{value}}', { value: timeAgo(publishedAt) })}
        </span>
      )}
      {unpublishedChanges && (
        <Badge variant="outline">{translate('Unpublished changes')}</Badge>
      )}
      {isDirty && (
        <span className="text-xs text-muted-foreground">
          {translate('Unsaved changes')}
        </span>
      )}
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            navigateAway(`/public-menu/preview/${encodeURIComponent(name)}`)
          }
        >
          <Eye aria-hidden className="size-4" />
          {translate('Preview')}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setQrOpen(true)}>
          <QrCode aria-hidden className="size-4" />
          {translate('QR code')}
        </Button>
        {unpublishedChanges && (
          <Button variant="ghost" size="sm" onClick={() => void revert()}>
            <RotateCcw aria-hidden className="size-4" />
            {translate('Revert changes')}
          </Button>
        )}
        {published && (
          <Button variant="ghost" size="sm" onClick={() => void unpublish()}>
            {translate('Unpublish')}
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          disabled={savingDraft}
          onClick={async () => {
            // Saving products reloads the editor, so keep the layout first.
            if (isDirty && !(await save())) return;
            setGridOpen(true);
          }}
        >
          <Table2 aria-hidden className="size-4" />
          {translate('Products')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={savingDraft || publishing}
          onClick={() => void save()}
        >
          {savingDraft ? translate('Saving…') : translate('Save draft')}
        </Button>
        <Button
          size="sm"
          data-tour="publish"
          disabled={publishing || savingDraft || (live && !unpublishedChanges && !isDirty)}
          onClick={() => void publish(save)}
        >
          {publishing
            ? translate('Publishing…')
            : live
              ? translate('Publish changes')
              : translate('Publish')}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label={translate('Show tour')}
          title={translate('Show tour')}
          onClick={showTour}
        >
          <CircleHelp aria-hidden className="size-4" />
        </Button>
      </div>
    </header>
  );

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
      <MenuEditor
        key={name}
        payload={editorData.payload}
        initialNodes={editorData.payload.layout.nodes}
        themes={editorData.themes}
        fontTheme={fontTheme}
        colorTheme={colorTheme}
        onThemeChange={changeTheme}
        onUploadImage={uploadBackground}
        onListImages={listBackgrounds}
        onSaveTheme={saveTheme}
        onDeleteTheme={deleteTheme}
        onSave={handleSave}
        onDirtyChange={setIsDirty}
        saving={saving}
        autoSaveDelay={AUTOSAVE_DELAY_MS}
        renderTopBar={renderTopBar}
        tourStorageKey={TOUR_STORAGE_KEY}
      />

      <ProductsDialog
        open={gridOpen}
        restaurant={editorData.payload.restaurant.name}
        currency={editorData.payload.restaurant.currency}
        onClose={() => {
          setGridOpen(false);
          if (gridChanged) {
            setGridChanged(false);
            setRevision((current) => current + 1);
          }
        }}
        onSaved={() => setGridChanged(true)}
      />

      <PublicMenuQrDialog
        open={qrOpen}
        onOpenChange={setQrOpen}
        publicUrl={editorData.public_url}
        logo={editorData.payload.restaurant.logo}
      />

      <Dialog
        open={renameTitle !== null}
        onOpenChange={(open) => !open && setRenameTitle(null)}
      >
        <DialogContent onClose={() => setRenameTitle(null)}>
          <DialogHeader>
            <DialogTitle>{translate('Rename menu')}</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-3 p-6 pt-2"
            onSubmit={(event) => {
              event.preventDefault();
              void rename();
            }}
          >
            <Input
              aria-label={translate('Menu title')}
              value={renameTitle ?? ''}
              maxLength={140}
              onChange={(event) => setRenameTitle(event.target.value)}
            />
            <Button type="submit" disabled={!renameTitle?.trim()}>
              {translate('Save')}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default PublicMenuEditorPage;
