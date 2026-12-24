import { useCallback, useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft, Eye, QrCode } from 'lucide-react';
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
  Select,
  Spinner,
  showToast,
} from '@ury/ui';
import { useNavigate, useParams } from 'react-router-dom';
import {
  publicMenuService,
  uploadPublicMenuImage,
  type PublicMenuEditorResponse,
  type PublicMenuRecord,
} from '../../services/public-menu';
import type { PublicMenuEditorThemeInput } from '@ury/menu-blocks/editor';
import { translate } from '../../i18n/translate';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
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
  }, [name]);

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

  const handleSave = useCallback(
    async (serialData: string): Promise<boolean> => {
      if (!name || !editorData) return false;
      setSaving(true);
      try {
        const saved = await publicMenuService.saveDraft(
          name,
          serialData,
          fontTheme,
          colorTheme,
        );
        setEditorData((current) =>
          current
            ? {
                ...current,
                menu: {
                  ...current.menu,
                  status: saved.status,
                  modified: saved.modified ?? current.menu.modified,
                },
              }
            : current,
        );
        setIsDirty(false);
        setHasSavedLayout(true);
        showToast.success(translate('Draft layout saved.'));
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
    [colorTheme, editorData, fontTheme, name],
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

  const publish = async () => {
    if (isDirty || !hasSavedLayout) {
      showToast.error(translate('Save the draft before publishing.'));
      return;
    }
    if (!name || !editorData) return;

    setPublishing(true);
    try {
      const published = await publicMenuService.publishMenu(name);
      setEditorData((current) =>
        current
          ? {
              ...current,
              menu: { ...current.menu, status: published.status },
            }
          : current,
      );
      showToast.success(translate('Public menu published.'));
    } catch (publishError) {
      showToast.error(
        errorMessage(publishError, translate('Failed to publish menu.')),
      );
    } finally {
      setPublishing(false);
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

  const renderTopBar = ({ save, saving: savingDraft }: MenuEditorTopBarControls) => (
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
      <Badge variant={editorData.menu.status === 'Published' ? 'success' : 'secondary'}>
        {translate(editorData.menu.status)}
      </Badge>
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
        <Button
          variant="outline"
          size="sm"
          disabled={savingDraft || publishing}
          onClick={save}
        >
          {savingDraft ? translate('Saving…') : translate('Save draft')}
        </Button>
        <Button
          size="sm"
          disabled={isDirty || !hasSavedLayout || publishing || savingDraft}
          title={
            hasSavedLayout
              ? undefined
              : translate('Open the menu editor and save a layout before publishing.')
          }
          onClick={() => void publish()}
        >
          {publishing ? translate('Publishing…') : translate('Publish')}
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
        onUploadImage={uploadPublicMenuImage}
        onSaveTheme={saveTheme}
        onDeleteTheme={deleteTheme}
        onSave={handleSave}
        onDirtyChange={setIsDirty}
        saving={saving}
        renderTopBar={renderTopBar}
      />

      <Dialog open={qrOpen} onOpenChange={setQrOpen}>
        <DialogContent onClose={() => setQrOpen(false)}>
          <DialogHeader>
            <DialogTitle>{translate('Public QR menu')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 p-6 pt-2">
            {editorData.public_url ? (
              <>
                <div className="flex justify-center">
                  <QRCodeSVG value={editorData.public_url} size={192} includeMargin />
                </div>
                <a
                  className="block break-all text-center text-sm text-primary underline"
                  href={editorData.public_url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {editorData.public_url}
                </a>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {translate('Activate a published menu to get its public QR link.')}
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default PublicMenuEditorPage;
