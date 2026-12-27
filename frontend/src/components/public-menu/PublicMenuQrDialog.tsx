import { useEffect, useState } from 'react';
import { Copy, Download } from 'lucide-react';
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Input,
  showToast,
} from '@ury/ui';
import { translate } from '../../i18n/translate';
import { drawQrCode } from './qr-canvas';

const COLOR_STORAGE_KEY = 'ury.publicMenu.qrColor';
const EXPORT_SIZE = 1024;

export function PublicMenuQrDialog({
  open,
  onOpenChange,
  publicUrl,
  logo,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  publicUrl: string | null;
  logo: string | null;
}) {
  const [color, setColor] = useState(
    () => window.localStorage.getItem(COLOR_STORAGE_KEY) ?? '#000000',
  );
  const [showLogo, setShowLogo] = useState(false);
  const [logoImage, setLogoImage] = useState<HTMLImageElement | null>(null);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!showLogo || !logo) {
      setLogoImage(null);
      return;
    }
    let active = true;
    const image = new Image();
    // Keeps the canvas exportable for logos served from another origin.
    image.crossOrigin = 'anonymous';
    image.onload = () => active && setLogoImage(image);
    image.onerror = () =>
      active && showToast.error(translate('Logo could not be loaded.'));
    image.src = logo;
    return () => {
      active = false;
    };
  }, [logo, showLogo]);

  useEffect(() => {
    const context = canvas?.getContext('2d');
    if (!context || !publicUrl) return;
    drawQrCode(context, { value: publicUrl, size: EXPORT_SIZE, color, logo: logoImage });
  }, [canvas, color, logoImage, publicUrl]);

  const changeColor = (value: string) => {
    setColor(value);
    window.localStorage.setItem(COLOR_STORAGE_KEY, value);
  };

  const download = () => {
    if (!canvas) return;
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = 'menu-qr.png';
    link.click();
  };

  const copy = async () => {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      showToast.success(translate('Link copied.'));
    } catch {
      showToast.error(translate('Could not copy the link.'));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onClose={() => onOpenChange(false)}>
        <DialogHeader>
          <DialogTitle>{translate('Public QR menu')}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 p-6 pt-2">
          {publicUrl ? (
            <>
              <div className="flex justify-center">
                <canvas
                  ref={setCanvas}
                  width={EXPORT_SIZE}
                  height={EXPORT_SIZE}
                  role="img"
                  aria-label={translate('Public QR menu')}
                  style={{ width: 192, height: 192 }}
                />
              </div>
              <div className="flex items-center justify-center gap-4 text-sm">
                <label className="flex items-center gap-2">
                  <Input
                    type="color"
                    size="sm"
                    className="h-8 w-10 cursor-pointer p-0.5"
                    value={color}
                    onChange={(event) => changeColor(event.target.value)}
                  />
                  {translate('QR color')}
                </label>
                <label className="flex items-center gap-2">
                  <Checkbox
                    checked={showLogo}
                    disabled={!logo}
                    onChange={(event) => setShowLogo(event.target.checked)}
                  />
                  {translate('Show logo')}
                </label>
              </div>
              <a
                className="block break-all text-center text-sm text-primary underline"
                href={publicUrl}
                target="_blank"
                rel="noreferrer"
              >
                {publicUrl}
              </a>
              <div className="flex justify-center gap-2">
                <Button variant="outline" size="sm" onClick={() => void copy()}>
                  <Copy aria-hidden className="mr-1.5 size-4" />
                  {translate('Copy link')}
                </Button>
                <Button size="sm" onClick={download}>
                  <Download aria-hidden className="mr-1.5 size-4" />
                  {translate('Download PNG')}
                </Button>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {translate('Activate a published menu to get its public QR link.')}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
