import { useRef, type ChangeEvent } from 'react';
import { Download, FileText, Upload } from 'lucide-react';
import { Button, Card, Input } from '@ury/ui';
import { translate } from '../../../i18n/translate';

export function CsvImportForm({
  fileName,
  busy,
  canImport,
  onTemplate,
  onExport,
  onFile,
}: {
  fileName: string;
  busy: boolean;
  canImport: boolean;
  onTemplate: () => void;
  onExport: () => void;
  onFile: (event: ChangeEvent<HTMLInputElement>) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={onTemplate} disabled={busy}>
          <FileText className="mr-2 h-4 w-4" />
          {translate('Download template')}
        </Button>
        <Button type="button" variant="outline" onClick={onExport} disabled={!canImport || busy}>
          <Download className="mr-2 h-4 w-4" />
          {translate('Export current menu')}
        </Button>
        <Button
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={!canImport || busy}
        >
          <Upload className="mr-2 h-4 w-4" />
          {translate('Choose CSV file')}
        </Button>
        <Input
          ref={fileInput}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          data-testid="menu-import-file"
          onChange={onFile}
        />
      </div>
      {fileName && (
        <Card className="inline-block px-3 py-1.5 text-sm text-muted-foreground">{fileName}</Card>
      )}
    </div>
  );
}
