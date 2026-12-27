import { useEffect, useState } from 'react';
import { MenuRenderer } from '@ury/menu-blocks';
import { Button, Card, Spinner } from '@ury/ui';
import { useNavigate, useParams } from 'react-router-dom';
import { PageToolbar } from '../../components/layout/PageToolbar';
import {
  publicMenuService,
  type PublicMenuEditorResponse,
} from '../../services/public-menu';
import { translate } from '../../i18n/translate';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function PublicMenuPreviewPage() {
  const { name = '' } = useParams();
  const navigate = useNavigate();
  const [editorData, setEditorData] = useState<PublicMenuEditorResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [device, setDevice] = useState<'mobile' | 'desktop'>('mobile');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void publicMenuService
      .getEditorPayload(name)
      .then((result) => {
        if (active) setEditorData(result);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(errorMessage(loadError, translate('Failed to load menu preview.')));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [name]);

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
          {error || translate('Menu preview is unavailable.')}
        </p>
        <Button className="mt-4" variant="outline" onClick={() => navigate('/public-menu')}>
          {translate('Back to public menus')}
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <PageToolbar className="justify-between">
        <div>
          <h1 className="text-xl font-semibold">{editorData.menu.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {translate('Draft preview')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(['mobile', 'desktop'] as const).map((option) => (
            <Button
              key={option}
              size="sm"
              variant={device === option ? 'default' : 'outline'}
              aria-pressed={device === option}
              onClick={() => setDevice(option)}
            >
              {translate(option === 'mobile' ? 'Mobile' : 'Desktop')}
            </Button>
          ))}
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              navigate(`/public-menu/editor/${encodeURIComponent(name)}`)
            }
          >
            {translate('Edit menu layout')}
          </Button>
        </div>
      </PageToolbar>
      <div
        className="mx-auto overflow-clip rounded-lg border border-border"
        style={{ width: device === 'mobile' ? 390 : '100%', maxWidth: '48rem' }}
      >
        <MenuRenderer payload={editorData.payload} />
      </div>
    </div>
  );
}

export default PublicMenuPreviewPage;
