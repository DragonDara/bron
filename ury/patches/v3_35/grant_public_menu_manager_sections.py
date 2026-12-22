"""Provision scoped access to public menu sections and their translations."""

from ury.patches.v3_35.add_public_menu_manager_role import execute as apply_role_permissions


def execute():
	apply_role_permissions()
