import { call } from '@ury/core';

export interface PublicMenuRestaurant {
  name: string;
  branch: string;
  public_slug?: string;
  public_menu_enabled: number;
  active_public_menu?: string;
}

export interface PublicMenuRecord {
  name: string;
  title: string;
  status: 'Draft' | 'Published';
  published_at?: string | null;
  modified?: string;
  is_active: boolean;
}

interface DeletePublicMenuResponse {
  name: string;
  deleted: boolean;
}

function unwrap<T>(result: unknown): T {
  if (result && typeof result === 'object' && 'message' in result) {
    return (result as { message: T }).message;
  }
  return result as T;
}

export const publicMenuService = {
  async listRestaurants(branch: string): Promise<PublicMenuRestaurant[]> {
    const result = await call.get<PublicMenuRestaurant[]>(
      'ury.ury.api.public_menu_admin.list_manageable_restaurants',
      { branch },
    );
    return unwrap<PublicMenuRestaurant[]>(result);
  },

  async listMenus(restaurant: string): Promise<PublicMenuRecord[]> {
    const result = await call.get<PublicMenuRecord[]>(
      'ury.ury.api.public_menu_admin.list_public_menus',
      { restaurant },
    );
    return unwrap<PublicMenuRecord[]>(result);
  },

  async createMenu(restaurant: string, title: string): Promise<PublicMenuRecord> {
    const result = await call.post<PublicMenuRecord>(
      'ury.ury.api.public_menu_admin.create_public_menu',
      { restaurant, title },
    );
    return unwrap<PublicMenuRecord>(result);
  },

  async renameMenu(name: string, title: string): Promise<PublicMenuRecord> {
    const result = await call.post<PublicMenuRecord>(
      'ury.ury.api.public_menu_admin.rename_public_menu',
      { name, title },
    );
    return unwrap<PublicMenuRecord>(result);
  },

  async duplicateMenu(name: string, title: string): Promise<PublicMenuRecord> {
    const result = await call.post<PublicMenuRecord>(
      'ury.ury.api.public_menu_admin.duplicate_public_menu',
      { name, title },
    );
    return unwrap<PublicMenuRecord>(result);
  },

  async deleteMenu(name: string): Promise<DeletePublicMenuResponse> {
    const result = await call.post<DeletePublicMenuResponse>(
      'ury.ury.api.public_menu_admin.delete_public_menu',
      { name },
    );
    return unwrap<DeletePublicMenuResponse>(result);
  },

  async publishMenu(name: string): Promise<PublicMenuRecord> {
    const result = await call.post<PublicMenuRecord>(
      'ury.ury.api.public_menu_admin.publish_public_menu',
      { name },
    );
    return unwrap<PublicMenuRecord>(result);
  },

  async unpublishMenu(name: string): Promise<PublicMenuRecord> {
    const result = await call.post<PublicMenuRecord>(
      'ury.ury.api.public_menu_admin.unpublish_public_menu',
      { name },
    );
    return unwrap<PublicMenuRecord>(result);
  },

  async setActiveMenu(name: string): Promise<{ name: string; active: boolean; enabled: boolean }> {
    const result = await call.post<{ name: string; active: boolean; enabled: boolean }>(
      'ury.ury.api.public_menu_admin.set_active_public_menu',
      { name },
    );
    return unwrap<{ name: string; active: boolean; enabled: boolean }>(result);
  },
};
