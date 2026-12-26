import { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, Input, Spinner, showToast } from '@ury/ui';
import { useBranchContext } from '../../context/BranchContext';
import { SearchableSelect, type Option } from '../../components/common/SearchableSelect';
import { PageToolbar } from '../../components/layout/PageToolbar';
import {
  publicMenuService,
  type PublicMenuRecord,
  type PublicMenuRestaurant,
} from '../../services/public-menu';
import { translate } from '../../i18n/translate';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function PublicMenuPage() {
  const { activeBranchId } = useBranchContext();
  const [restaurants, setRestaurants] = useState<PublicMenuRestaurant[]>([]);
  const [selectedRestaurant, setSelectedRestaurant] = useState('');
  const [menus, setMenus] = useState<PublicMenuRecord[]>([]);
  const [restaurantLoading, setRestaurantLoading] = useState(true);
  const [menusLoading, setMenusLoading] = useState(false);
  const [restaurantError, setRestaurantError] = useState('');
  const [menusError, setMenusError] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [pendingMenu, setPendingMenu] = useState('');
  const [editingMenu, setEditingMenu] = useState('');
  const [editingTitle, setEditingTitle] = useState('');
  const restaurantRequest = useRef(0);
  const menuRequest = useRef(0);

  const loadRestaurants = useCallback(async () => {
    const request = ++restaurantRequest.current;
    setRestaurantLoading(true);
    setRestaurantError('');
    setRestaurants([]);
    setSelectedRestaurant('');
    try {
      const results = await publicMenuService.listRestaurants(activeBranchId);
      if (request !== restaurantRequest.current) return;
      setRestaurants(results);
      setSelectedRestaurant((current) =>
        results.some((restaurant) => restaurant.name === current)
          ? current
          : results[0]?.name ?? '',
      );
    } catch (error) {
      if (request === restaurantRequest.current) {
        setRestaurantError(
          errorMessage(error, translate('Failed to load restaurants.')),
        );
      }
    } finally {
      if (request === restaurantRequest.current) setRestaurantLoading(false);
    }
  }, [activeBranchId]);

  const loadMenus = useCallback(async () => {
    if (!selectedRestaurant) {
      menuRequest.current += 1;
      setMenus([]);
      setMenusError('');
      setMenusLoading(false);
      return;
    }

    const request = ++menuRequest.current;
    setMenusLoading(true);
    setMenusError('');
    try {
      const results = await publicMenuService.listMenus(selectedRestaurant);
      if (request === menuRequest.current) setMenus(results);
    } catch (error) {
      if (request === menuRequest.current) {
        setMenusError(errorMessage(error, translate('Failed to load public menus.')));
      }
    } finally {
      if (request === menuRequest.current) setMenusLoading(false);
    }
  }, [selectedRestaurant]);

  useEffect(() => {
    void loadRestaurants();
  }, [loadRestaurants]);

  useEffect(() => {
    void loadMenus();
  }, [loadMenus]);

  const refreshMenus = async () => {
    try {
      const updatedMenus = await publicMenuService.listMenus(selectedRestaurant);
      setMenus(updatedMenus);
      setMenusError('');
    } catch (error) {
      setMenusError(errorMessage(error, translate('Failed to refresh public menus.')));
    }
  };

  // Publishing and unpublishing change the public URL shown above the list.
  const refreshRestaurants = async () => {
    const request = restaurantRequest.current;
    try {
      const results = await publicMenuService.listRestaurants(activeBranchId);
      if (request === restaurantRequest.current) setRestaurants(results);
    } catch {
      // The status line stays as it was; the menu list reports its own errors.
    }
  };

  const handleCreate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = newTitle.trim();
    if (!selectedRestaurant || !title) return;

    setCreating(true);
    try {
      await publicMenuService.createMenu(selectedRestaurant, title);
      setNewTitle('');
      await refreshMenus();
      showToast.success(translate('Public menu created.'));
    } catch (error) {
      showToast.error(errorMessage(error, translate('Failed to create public menu.')));
    } finally {
      setCreating(false);
    }
  };

  const runMenuAction = async (
    menu: PublicMenuRecord,
    action: () => Promise<unknown>,
    successMessage: string,
  ): Promise<boolean> => {
    setPendingMenu(menu.name);
    try {
      await action();
      await Promise.all([refreshMenus(), refreshRestaurants()]);
      showToast.success(translate(successMessage));
      return true;
    } catch (error) {
      showToast.error(errorMessage(error, translate('Failed to update public menu.')));
      return false;
    } finally {
      setPendingMenu('');
    }
  };

  const handleRename = async (menu: PublicMenuRecord) => {
    const title = editingTitle.trim();
    if (!title) {
      showToast.error(translate('Menu title is required.'));
      return;
    }

    const renamed = await runMenuAction(
      menu,
      () => publicMenuService.renameMenu(menu.name, title),
      'Public menu renamed.',
    );
    if (renamed) {
      setEditingMenu('');
      setEditingTitle('');
    }
  };

  const handleDuplicate = (menu: PublicMenuRecord) =>
    runMenuAction(
      menu,
      () =>
        publicMenuService.duplicateMenu(
          menu.name,
          translate('{{title}} (copy)', { title: menu.title }),
        ),
      'Public menu duplicated.',
    );

  const handleDelete = (menu: PublicMenuRecord) => {
    if (
      !window.confirm(
        translate('Delete "{{title}}"? This cannot be undone.', {
          title: menu.title,
        }),
      )
    ) {
      return;
    }
    return runMenuAction(
      menu,
      () => publicMenuService.deleteMenu(menu.name),
      'Public menu deleted.',
    );
  };

  const restaurantOptions: Option[] = restaurants.map((restaurant) => ({
    value: restaurant.name,
    label: restaurant.name,
  }));
  const selectedRestaurantRecord = restaurants.find(
    (restaurant) => restaurant.name === selectedRestaurant,
  );

  return (
    <div className="space-y-6">
      <PageToolbar className="justify-between">
        <div>
          <h1 className="text-xl font-semibold text-foreground">
            {translate('Public QR menus')}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {translate('Manage menu drafts and choose which published menu is live.')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/public-menu/sections"
            className="inline-flex h-9 items-center rounded-md border border-input bg-background px-3.5 text-[13px] font-medium text-foreground shadow-sm hover:bg-accent"
          >
            {translate('Menu sections')}
          </Link>
          <Link
            to="/public-menu/translations"
            className="inline-flex h-9 items-center rounded-md border border-input bg-background px-3.5 text-[13px] font-medium text-foreground shadow-sm hover:bg-accent"
          >
            {translate('Menu translations')}
          </Link>
          <Link
            to="/public-menu/import"
            className="inline-flex h-9 items-center rounded-md border border-input bg-background px-3.5 text-[13px] font-medium text-foreground shadow-sm hover:bg-accent"
          >
            {translate('Import menu items')}
          </Link>
          <Link
            to="/public-menu/profile"
            className="inline-flex h-9 items-center rounded-md border border-input bg-background px-3.5 text-[13px] font-medium text-foreground shadow-sm hover:bg-accent"
          >
            {translate('Public profile')}
          </Link>
        </div>
      </PageToolbar>

      <Card className="p-5">
        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="public-menu-restaurant" className="text-sm font-medium">
              {translate('Restaurant')}
            </label>
            {restaurantLoading ? (
              <Spinner />
            ) : (
              <SearchableSelect
                id="public-menu-restaurant"
                value={selectedRestaurant}
                options={restaurantOptions}
                placeholder={translate('Select a restaurant')}
                strict
                disabled={restaurants.length === 0}
                onChange={(_, value) => setSelectedRestaurant(value)}
              />
            )}
            {restaurantError && (
              <p role="alert" className="text-sm text-destructive">
                {restaurantError}
              </p>
            )}
            {!restaurantLoading && !restaurantError && restaurants.length === 0 && (
              <p className="text-sm text-muted-foreground">
                {translate('No manageable restaurants are available for this branch.')}
              </p>
            )}
          </div>

          <form onSubmit={handleCreate} className="flex items-end gap-2">
            <div className="min-w-0 flex-1 space-y-2">
              <label htmlFor="new-public-menu-title" className="text-sm font-medium">
                {translate('New menu')}
              </label>
              <Input
                id="new-public-menu-title"
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                placeholder={translate('Menu title')}
                maxLength={140}
                disabled={!selectedRestaurant || creating}
              />
            </div>
            <Button
              type="submit"
              disabled={!selectedRestaurant || !newTitle.trim() || creating}
            >
              <Plus className="mr-2 h-4 w-4" />
              {translate('Create')}
            </Button>
          </form>
        </div>
      </Card>

      {selectedRestaurantRecord && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>{translate('Public URL status:')}</span>
          <Badge variant={selectedRestaurantRecord.public_menu_enabled ? 'success' : 'secondary'}>
            {translate(selectedRestaurantRecord.public_menu_enabled ? 'Enabled' : 'Disabled')}
          </Badge>
          {selectedRestaurantRecord.public_slug && (
            <span>
              {translate('Slug: {{slug}}', {
                slug: selectedRestaurantRecord.public_slug,
              })}
            </span>
          )}
          {selectedRestaurantRecord.public_url && (
            <a
              href={selectedRestaurantRecord.public_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              <ExternalLink aria-hidden className="h-3.5 w-3.5" />
              {translate('Open on site')}
            </a>
          )}
        </div>
      )}

      <section aria-labelledby="public-menu-list-heading" className="space-y-3">
        <h2 id="public-menu-list-heading" className="text-lg font-semibold">
          {translate('Menus')}
        </h2>
        {menusLoading ? (
          <div className="flex justify-center py-8">
            <Spinner />
          </div>
        ) : menusError ? (
          <p role="alert" className="text-sm text-destructive">
            {menusError}
          </p>
        ) : menus.length === 0 ? (
          <Card className="p-6 text-sm text-muted-foreground">
            {translate('No public menus yet. Create a menu to start a draft.')}
          </Card>
        ) : (
          <div className="space-y-3">
            {menus.map((menu) => {
              const isPending = pendingMenu === menu.name;
              const isEditing = editingMenu === menu.name;
              return (
                <Card key={menu.name} className="flex flex-wrap items-center gap-4 p-4">
                  <div className="min-w-[220px] flex-1">
                    {isEditing ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          aria-label={translate('New title for {{title}}', {
                            title: menu.title,
                          })}
                          value={editingTitle}
                          onChange={(event) => setEditingTitle(event.target.value)}
                          maxLength={140}
                          disabled={isPending}
                          className="max-w-sm"
                        />
                        <Button
                          size="sm"
                          disabled={isPending || !editingTitle.trim()}
                          onClick={() => void handleRename(menu)}
                        >
                          {translate('Save')}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isPending}
                          onClick={() => {
                            setEditingMenu('');
                            setEditingTitle('');
                          }}
                        >
                          {translate('Cancel')}
                        </Button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-medium text-foreground">{menu.title}</h3>
                        <Badge variant={menu.status === 'Published' ? 'success' : 'secondary'}>
                          {translate(menu.status)}
                        </Badge>
                        {menu.is_active && (
                          <Badge variant="outline">{translate('Active')}</Badge>
                        )}
                      </div>
                    )}
                    <p className="mt-1 text-xs text-muted-foreground">
                      {menu.name}
                      {menu.published_at
                        ? ` · ${translate('Published {{value}}', {
                            value: menu.published_at,
                          })}`
                        : ''}
                    </p>
                  </div>

                  {!isEditing && (
                    <div className="flex flex-wrap gap-2">
                      <Link
                        to={`/public-menu/editor/${encodeURIComponent(menu.name)}`}
                        className="inline-flex h-8 items-center rounded-md border border-input bg-background px-3 text-xs font-medium text-foreground hover:bg-accent"
                      >
                        {translate('Edit menu layout')}
                      </Link>
                      <Link
                        to={`/public-menu/preview/${encodeURIComponent(menu.name)}`}
                        className="inline-flex h-8 items-center rounded-md border border-input bg-background px-3 text-xs font-medium text-foreground hover:bg-accent"
                      >
                        {translate('Preview')}
                      </Link>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isPending}
                        onClick={() => {
                          setEditingMenu(menu.name);
                          setEditingTitle(menu.title);
                        }}
                        aria-label={translate('Rename {{title}}', {
                          title: menu.title,
                        })}
                      >
                        <Pencil className="mr-1.5 h-4 w-4" />
                        {translate('Rename')}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isPending}
                        onClick={() => void handleDuplicate(menu)}
                        aria-label={translate('Duplicate {{title}}', {
                          title: menu.title,
                        })}
                      >
                        <Copy className="mr-1.5 h-4 w-4" />
                        {translate('Duplicate')}
                      </Button>
                      {menu.status === 'Published' ? (
                        <>
                          {!menu.is_active && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isPending}
                              onClick={() =>
                                void runMenuAction(
                                  menu,
                                  () => publicMenuService.setActiveMenu(menu.name),
                                  'Active public menu updated.',
                                )
                              }
                            >
                              {translate('Set active')}
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isPending}
                            onClick={() =>
                              void runMenuAction(
                                menu,
                                () => publicMenuService.unpublishMenu(menu.name),
                                'Public menu unpublished.',
                              )
                            }
                          >
                            {translate('Unpublish')}
                          </Button>
                        </>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isPending || menu.has_layout === false}
                          title={
                            menu.has_layout === false
                              ? translate('Open the menu editor and save a layout before publishing.')
                              : undefined
                          }
                          onClick={() =>
                            void runMenuAction(
                              menu,
                              async () => {
                                await publicMenuService.publishMenu(menu.name);
                                // Publishing makes this the menu guests see.
                                await publicMenuService.setActiveMenu(menu.name);
                              },
                              'Public menu published.',
                            )
                          }
                        >
                          {translate('Publish')}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isPending || menu.is_active}
                        onClick={() => void handleDelete(menu)}
                        aria-label={translate('Delete {{title}}', {
                          title: menu.title,
                        })}
                      >
                        <Trash2 className="mr-1.5 h-4 w-4" />
                        {translate('Delete')}
                      </Button>
                    </div>
                  )}
                  {isPending && <Spinner />}
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
