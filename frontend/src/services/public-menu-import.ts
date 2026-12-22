import { call } from '@ury/core';

export type MenuImportSource = 'standard' | 'kami';
export type MenuImportAction = 'create' | 'update' | 'unchanged';

export interface MenuImportRowError {
  row: number;
  errors: Array<{ code: string; message: string }>;
}

export interface MenuImportSummary {
  items: number;
  variants: number;
  create: number;
  update: number;
  unchanged: number;
  new_courses: number;
  images_skipped: number;
}

export interface MenuImportPlanItem {
  name: string;
  external_id: string | null;
  item_code: string;
  category: string | null;
  price: number;
  variants: Array<{ name: string; price: number }>;
  action: MenuImportAction;
  rows: number[];
  image: boolean;
}

export interface MenuImportPreview {
  valid: boolean;
  source: MenuImportSource;
  row_count: number;
  errors: MenuImportRowError[];
  summary?: MenuImportSummary;
  items?: MenuImportPlanItem[];
  truncated?: boolean;
}

export interface MenuImportResult {
  source: MenuImportSource;
  row_count: number;
  summary: MenuImportSummary;
}

export interface MenuImportCsvFile {
  file_name: string;
  csv: string;
}

export const MAX_MENU_IMPORT_BYTES = 2 * 1024 * 1024;

function unwrap<T>(result: unknown): T {
  if (result && typeof result === 'object' && 'message' in result) {
    return (result as { message: T }).message;
  }
  return result as T;
}

export function downloadCsvFile({ file_name, csv }: MenuImportCsvFile): void {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = file_name;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export const publicMenuImportService = {
  async getTemplate(): Promise<MenuImportCsvFile> {
    const result = await call.get<MenuImportCsvFile>(
      'ury.ury.api.menu_import.get_menu_import_template',
    );
    return unwrap<MenuImportCsvFile>(result);
  },

  async exportItems(restaurant: string): Promise<MenuImportCsvFile> {
    const result = await call.get<MenuImportCsvFile>(
      'ury.ury.api.menu_import.export_menu_items_csv',
      { restaurant },
    );
    return unwrap<MenuImportCsvFile>(result);
  },

  async preview(restaurant: string, csvContent: string): Promise<MenuImportPreview> {
    const result = await call.post<MenuImportPreview>(
      'ury.ury.api.menu_import.preview_menu_csv_import',
      { restaurant, csv_content: csvContent },
    );
    return unwrap<MenuImportPreview>(result);
  },

  async commit(restaurant: string, csvContent: string): Promise<MenuImportResult> {
    const result = await call.post<MenuImportResult>(
      'ury.ury.api.menu_import.commit_menu_csv_import',
      { restaurant, csv_content: csvContent },
    );
    return unwrap<MenuImportResult>(result);
  },
};
