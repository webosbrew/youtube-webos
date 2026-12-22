/**
 * Shared helpers for filtering items out of YouTube TV (leanback) JSON
 * responses.
 */

export const MAX_DEPTH = 60;

// Item-level renderers (one tile / one menu entry). Containers such as
// shelves are not listed here, so a shelf is never dropped just because one
// of its tiles matched - the tile is dropped instead.
export const ITEM_KEYS = [
  'tileRenderer',
  'videoRenderer',
  'compactVideoRenderer',
  'gridVideoRenderer',
  'lockupViewModel',
  'guideEntryRenderer',
  'tabRenderer',
  'pivotBarItemRenderer',
  'chipCloudChipRenderer',
  'buttonRenderer'
];

/**
 * Returns the renderer key and value of an item-level renderer, or null.
 */
export function getItemRenderer(item) {
  if (item == null || typeof item !== 'object') return null;
  for (const key of ITEM_KEYS) {
    if (key in item) return { key, value: item[key] };
  }
  return null;
}

/**
 * The commands that run when an item is selected. Only these say where an
 * item leads; titles, descriptions and long-press menus never do.
 *
 * Note: `tabRenderer.content` holds a whole page (for example a channel's
 * Home tab with many tiles) and is deliberately not included.
 */
export function getPrimaryCommands(key, r) {
  if (r == null || typeof r !== 'object') return [];
  const cmds = [
    r.navigationEndpoint,
    r.onSelectCommand,
    r.command,
    r.serviceEndpoint,
    r.endpoint,
    r.rendererContext?.commandContext?.onTap
  ];
  if (key === 'tabRenderer') {
    // A tab only leads to its endpoint.
    return [r.endpoint].filter(Boolean);
  }
  return cmds.filter(Boolean);
}

/**
 * Walk a (small) command object and call `visit(key, value)` for every
 * primitive leaf. Stops early if `visit` returns true.
 */
export function someLeaf(obj, visit, depth = 0) {
  if (obj == null || depth > 25 || typeof obj !== 'object') return false;
  for (const k in obj) {
    const v = obj[k];
    if (v != null && typeof v === 'object') {
      if (visit(k, v)) return true;
      if (someLeaf(v, visit, depth + 1)) return true;
    } else if (visit(k, v)) {
      return true;
    }
  }
  return false;
}

function shelfItems(shelf) {
  const content = shelf?.content;
  if (!content) return null;
  return (
    content.horizontalListRenderer?.items ??
    content.gridRenderer?.items ??
    content.verticalListRenderer?.items ??
    null
  );
}

/**
 * Remove every array element for which `shouldRemove(item)` is true,
 * anywhere in `root`. Shelves that we emptied ourselves are dropped too
 * (shelves that arrived empty are left alone - they may be filled later).
 *
 * Arrays are filtered in place so references held elsewhere stay valid.
 * Returns the number of removed items.
 */
export function filterTree(root, shouldRemove) {
  let removed = 0;

  function walk(node, depth) {
    if (node == null || typeof node !== 'object' || depth > MAX_DEPTH) return;

    if (Array.isArray(node)) {
      let w = 0;
      for (let r = 0; r < node.length; r++) {
        const item = node[r];
        if (shouldRemove(item)) {
          removed++;
          continue;
        }
        const before = removed;
        walk(item, depth + 1);
        if (removed > before && item?.shelfRenderer) {
          const list = shelfItems(item.shelfRenderer);
          if (Array.isArray(list) && list.length === 0) {
            removed++;
            continue;
          }
        }
        node[w++] = item;
      }
      node.length = w;
      return;
    }

    for (const key in node) {
      const value = node[key];
      if (value && typeof value === 'object') walk(value, depth + 1);
    }
  }

  walk(root, 0);
  return removed;
}
