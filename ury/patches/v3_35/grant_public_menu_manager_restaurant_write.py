"""Reapply public-menu role permissions after adding guarded Restaurant writes."""

from ury.patches.v3_35.add_public_menu_manager_role import execute as apply_role_permissions


def execute():
	apply_role_permissions()
