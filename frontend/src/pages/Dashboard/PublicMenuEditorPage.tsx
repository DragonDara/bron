import { useCallback, useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { MenuEditor } from '@ury/menu-blocks/editor';
import { Button, Card, Spinner, showToast } from '@ury/ui';
import { useNavigate, useParams } from 'react-router-dom';
import { PageToolbar } from '../../components/layout/PageToolbar';
import {
  publicMenuService,
  type PublicMenuEditorResponse,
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
  const [error, setError] = useState('');
  const request = useRef(0);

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
    if (isDirty) {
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
      <div className="flex justify-center py-12">
        <Spinner />
      </div>
    );
  }
  if (error || !editorData) {
    return (
      <Card className="p-6">
        <p role="alert" className="text-sm text-destructive">
          {error || translate('Menu editor data is unavailable.')}
        </p>
        <Button className="mt-4" variant="outline" onClick={() => navigate('/public-menu')}>
          {translate('Back to public menus')}
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <PageToolbar className="flex-wrap justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{editorData.menu.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {translate('Draft editor')} · {editorData.menu.status}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => navigateAway('/public-menu')}
          >
            {translate('Back to public menus')}
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              navigateAway(`/public-menu/preview/${encodeURIComponent(name)}`)
            }
          >
            {translate('Preview')}
          </Button>
          <Button
            disabled={isDirty || publishing || saving}
            onClick={() => void publish()}
          >
            {publishing ? translate('Publishing…') : translate('Publish')}
          </Button>
        </div>
      </PageToolbar>

      {editorData.public_url ? (
        <Card className="flex flex-wrap items-center gap-4 p-4">
          <QRCodeSVG value={editorData.public_url} size={112} includeMargin />
          <div className="min-w-0">
            <h2 className="font-medium">{translate('Public QR menu')}</h2>
            <a
              className="break-all text-sm text-primary underline"
              href={editorData.public_url}
              target="_blank"
              rel="noreferrer"
            >
              {editorData.public_url}
            </a>
          </div>
        </Card>
      ) : (
        <p className="text-sm text-muted-foreground">
          {translate('Activate a published menu to get its public QR link.')}
        </p>
      )}

      <MenuEditor
        payload={editorData.payload}
        initialNodes={editorData.payload.layout.nodes}
        themes={editorData.themes}
        fontTheme={fontTheme}
        colorTheme={colorTheme}
        onThemeChange={changeTheme}
        onSaveTheme={saveTheme}
        onDeleteTheme={deleteTheme}
        onSave={handleSave}
        onDirtyChange={setIsDirty}
        saving={saving}
      />
    </div>
  );
}

export default PublicMenuEditorPage;
