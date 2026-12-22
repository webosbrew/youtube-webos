/**
 * Pure Shorts detection for YouTube TV (leanback) JSON responses.
 *
 * Only where an item leads is checked (its navigation command and its
 * content-type enums), never its title or description: a regular video
 * called "my /shorts/ tips" must stay visible.
 */
import {
  filterTree,
  getItemRenderer,
  getPrimaryCommands,
  someLeaf
} from './json-filter';

const SHELF_SHORTS = 'TVHTML5_SHELF_RENDERER_TYPE_SHORTS';

// Renderers that only ever hold Shorts.
const SHORTS_ONLY_KEYS = [
  'reelShelfRenderer',
  'reelItemRenderer',
  'shortsLockupViewModel',
  'reelPlayerOverlayRenderer'
];

// Enum-valued fields (never free text) that may name the Shorts type.
const ENUM_FIELDS = ['contentType', 'style', 'tileStyle', 'webPageType'];

/**
 * Channel tab endpoints carry the tab name in base64 protobuf `params`
 * (for example "EgZzaG9ydHPyBgUKA5oBAA%3D%3D" for the Shorts tab).
 */
function isShortsTabParams(value) {
  if (value.length > 200) return false;
  try {
    const bin = window.atob(
      decodeURIComponent(value).replace(/-/g, '+').replace(/_/g, '/')
    );
    // field 2 (0x12), length 6, "shorts"
    return bin.indexOf('\x12\x06shorts') !== -1;
  } catch {
    return false;
  }
}

/**
 * True if a navigation command opens a Short or the Shorts feed.
 */
export function isShortsCommand(cmd) {
  if (cmd == null || typeof cmd !== 'object') return false;
  return someLeaf(cmd, (key, value) => {
    if (key === 'reelWatchEndpoint') return true;
    if (typeof value !== 'string') return false;
    switch (key) {
      case 'browseId':
        return value === 'FEshorts';
      case 'url':
        // /shorts/<id>, https://youtube.com/shorts/<id>, or a channel's
        // Shorts tab (/@name/shorts, /channel/UC.../shorts).
        return /^(?:https?:\/\/(?:www\.|m\.)?youtube\.com)?(?:\/shorts\/|\/(?:@[^/?#]+|channel\/[\w-]+|c\/[^/?#]+|user\/[^/?#]+)\/shorts\/?(?:[?#]|$))/.test(
          value
        );
      case 'params':
        return isShortsTabParams(value);
      case 'webPageType':
        return value === 'WEB_PAGE_TYPE_SHORTS';
      default:
        return false;
    }
  });
}

function hasShortsEnum(r) {
  for (const f of ENUM_FIELDS) {
    const v = r?.[f];
    if (typeof v === 'string' && /(?:^|_)SHORTS?(?:_|$)/.test(v)) return true;
  }
  return false;
}

export function isShortsItem(item) {
  if (item == null || typeof item !== 'object') return false;

  for (const key of SHORTS_ONLY_KEYS) {
    if (key in item) return true;
  }

  const shelf = item.shelfRenderer;
  if (shelf) {
    if (shelf.tvhtml5ShelfRendererType === SHELF_SHORTS) return true;
    if (shelf.isShorts === true) return true;
  }
  if (item.richShelfRenderer?.isShorts === true) return true;

  const renderer = getItemRenderer(item);
  if (!renderer) return false;
  if (hasShortsEnum(renderer.value)) return true;
  return getPrimaryCommands(renderer.key, renderer.value).some(isShortsCommand);
}

export function removeShortsFromResponse(r) {
  if (r == null || typeof r !== 'object') return 0;
  let removed = 0;

  // Shorts player feed ("reel watch sequence"): nothing to play next.
  if (Array.isArray(r.entries)) {
    const before = r.entries.length;
    r.entries = r.entries.filter((e) => !isShortsCommand(e?.command));
    removed += before - r.entries.length;
  }

  removed += filterTree(r, isShortsItem);
  return removed;
}
