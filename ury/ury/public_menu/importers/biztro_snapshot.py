"""Convert a decoded Biztro Craft.js node map into a v2 layout snapshot.

v2 snapshots hold layout only. Blocks reference Frappe identifiers (course
names, item codes) instead of embedding Biztro catalog rows, and the catalog
is merged in at render time.
"""

import copy

SNAPSHOT_VERSION = 2


def convert_snapshot(nodes, course_names_by_category_id, item_codes_by_item_id, background_image=None):
	"""Return (v2 nodes, report). `nodes` is not mutated.

	`background_image` is the Frappe URL of the migrated menu background. Biztro
	storage URLs are never kept, since that storage is deleted after cutover.
	"""
	nodes = copy.deepcopy(nodes or {})
	report = {"pruned": [], "sections_flattened": 0, "backgrounds_dropped": 0}

	for key in list(nodes):
		node = nodes.get(key)
		if node is None:
			continue
		name = (node.get("type") or {}).get("resolvedName")
		props = node.setdefault("props", {})

		if name == "ContainerBlock":
			value = props.get("backgroundImage")
			# Uploads are stored as URLs or storage keys; pattern names have no slash.
			if isinstance(value, str) and "/" in value and not value.startswith("/files/"):
				if background_image:
					props["backgroundImage"] = background_image
				else:
					props["backgroundImage"] = "none"
					report["backgrounds_dropped"] += 1
		elif name == "HeaderBlock":
			props.pop("organization", None)
			props.pop("location", None)
		elif name == "FeaturedBlock":
			props.pop("items", None)
		elif name == "CategoryBlock":
			category_id = (props.get("data") or {}).get("id")
			course = course_names_by_category_id.get(category_id)
			if not course:
				_prune(nodes, key, report, f"category {category_id}")
				continue
			props.pop("data", None)
			props["course"] = course
		elif name == "ItemBlock":
			item_id = (props.get("item") or {}).get("id")
			item_code = item_codes_by_item_id.get(item_id)
			if not item_code:
				_prune(nodes, key, report, f"item {item_id}")
				continue
			props.pop("item", None)
			props["item_code"] = item_code
		elif name == "MenuSectionBlock":
			_flatten(nodes, key)
			report["sections_flattened"] += 1

	_drop_missing_children(nodes)
	return nodes, report


def _drop_missing_children(nodes):
	"""Biztro layouts can reference deleted blocks, which the editor cannot open."""
	for node in nodes.values():
		if node.get("nodes"):
			node["nodes"] = [child for child in node["nodes"] if child in nodes]
		if node.get("linkedNodes"):
			node["linkedNodes"] = {
				key: child for key, child in node["linkedNodes"].items() if child in nodes
			}


def _detach(nodes, key):
	parent = nodes.get(nodes[key].get("parent"))
	if parent and key in parent.get("nodes", []):
		parent["nodes"] = [child for child in parent["nodes"] if child != key]
	return parent


def _prune(nodes, key, report, reason):
	_detach(nodes, key)
	stack = [key]
	while stack:
		current = nodes.pop(stack.pop(), None)
		if current:
			stack.extend(current.get("nodes", []))
	report["pruned"].append(reason)


def _flatten(nodes, key):
	"""Replace a MenuSectionBlock by its children in the same parent."""
	node = nodes[key]
	parent = nodes.get(node.get("parent"))
	children = node.get("nodes", [])
	if parent:
		siblings = parent.get("nodes", [])
		index = siblings.index(key) if key in siblings else len(siblings)
		parent["nodes"] = siblings[:index] + children + siblings[index + 1 :]
		for child in children:
			if child in nodes:
				nodes[child]["parent"] = node.get("parent")
	del nodes[key]
