/* eslint no-redeclare: 0 */
import { configRead } from './config';
import { getPlayerManager, PlayerMode } from './player_api';

/**
 * Remove YouTube Shorts everywhere (home, subscriptions, search, channels,
 * related videos, side menu) and refuse to play them if one still gets opened.
 *
 * Works on the JSON responses of the YouTube TV (leanback) client, so it does
 * not depend on DOM class names.
 */

const SHELF_SHORTS = 'TVHTML5_SHELF_RENDERER_TYPE_SHORTS';

// Renderers that only ever hold Shorts.
const SHORTS_ONLY_KEYS = [
  'reelShelfRenderer',
  'reelItemRenderer',
  'shortsLockupViewModel',
  'reelPlayerOverlayRenderer'
];

// Markers that, found inside a single tile, mean the tile opens a Short.
const SHORTS_MARKERS = ['reelWatchEndpoint', '/shorts/', 'FEshorts'];

// Item-level renderers (one tile / one menu entry). Containers such as shelves
// are not listed here, so a shelf is never dropped just because one of its
// tiles is a Short - the tile is dropped instead.
const ITEM_KEYS = [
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

const MAX_DEPTH = 60;

function isShortsShelf(obj) {
  const shelf = obj?.shelfRenderer;
  if (!shelf) return false;
  if (shelf.tvhtml5ShelfRendererType === SHELF_SHORTS) return true;
  if (shelf.isShorts === true) return true;
  return false;
}

function containsMarker(obj, depth = 0) {
  if (obj == null || depth > MAX_DEPTH) return false;
  if (typeof obj === 'string') {
    return SHORTS_MARKERS.some((m) => obj.includes(m));
  }
  if (typeof obj !== 'object') return false;
  for (const key in obj) {
    if (SHORTS_MARKERS.includes(key)) return true;
    if (containsMarker(obj[key], depth + 1)) return true;
  }
  return false;
}

function isShortsItem(item) {
  if (item == null || typeof item !== 'object') return false;

  for (const key of SHORTS_ONLY_KEYS) {
    if (key in item) return true;
  }

  if (isShortsShelf(item)) return true;
  if (item.richShelfRenderer?.isShorts === true) return true;

  for (const key of ITEM_KEYS) {
    if (key in item) {
      return containsMarker(item[key]);
    }
  }

  return false;
}

// Lists that are left empty after filtering - drop their parent shelf too,
// otherwise the UI may show an empty row.
function isEmptyShelf(item) {
  const shelf = item?.shelfRenderer;
  if (!shelf) return false;
  const content = shelf.content;
  if (!content) return false;
  const list =
    content.horizontalListRenderer?.items ??
    content.gridRenderer?.items ??
    content.verticalListRenderer?.items;
  return Array.isArray(list) && list.length === 0;
}

let removedCount = 0;

function scrub(node, depth = 0) {
  if (node == null || typeof node !== 'object' || depth > MAX_DEPTH) return;

  if (Array.isArray(node)) {
    // Filter in place so references held elsewhere stay valid.
    let w = 0;
    for (let r = 0; r < node.length; r++) {
      const item = node[r];
      if (isShortsItem(item)) {
        removedCount++;
        continue;
      }
      scrub(item, depth + 1);
      if (isEmptyShelf(item)) {
        removedCount++;
        continue;
      }
      node[w++] = item;
    }
    node.length = w;
    return;
  }

  for (const key in node) {
    const value = node[key];
    if (value && typeof value === 'object') scrub(value, depth + 1);
  }
}

function removeShortsFromResponse(r) {
  if (r == null || typeof r !== 'object') return;

  // Shorts player feed ("reel watch sequence"): nothing to play next.
  if (Array.isArray(r.entries)) {
    const before = r.entries.length;
    r.entries = r.entries.filter((e) => !containsMarker(e?.command));
    removedCount += before - r.entries.length;
  }

  scrub(r);
}

const origParse = JSON.parse;
JSON.parse = function () {
  const r = origParse.apply(this, arguments);
  if (!configRead('removeShorts')) return r;

  try {
    removedCount = 0;
    removeShortsFromResponse(r);
    if (removedCount > 0) {
      console.info('[shorts] removed', removedCount, 'Shorts item(s)');
    }
  } catch (err) {
    console.warn('[shorts] filter error', err);
  }
  return r;
};

// Last line of defence: if a Short starts playing anyway (e.g. from a link or
// a place we did not filter), stop it and go back.
(async () => {
  try {
    const manager = await getPlayerManager();
    const stopIfShorts = () => {
      if (!configRead('removeShorts')) return;
      if (manager.playerMode !== PlayerMode.SHORTS) return;
      console.info('[shorts] blocked Shorts playback');
      const player = manager.player;
      try {
        player.pauseVideo?.();
        player.stopVideo?.();
      } catch {
        /* ignore */
      }
      window.history.back();
    };
    manager.addEventListener('newVideo', stopIfShorts);
    manager.addEventListener('playbackStart', stopIfShorts);
  } catch (err) {
    console.warn('[shorts] player hook failed', err);
  }
})();
