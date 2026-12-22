/* eslint no-redeclare: 0 */
import { configRead } from './config';
import { getPlayerManager, PlayerMode } from './player_api';
import { removeShortsFromResponse } from './shorts-filter';

/**
 * Remove YouTube Shorts everywhere (home, subscriptions, search, channels,
 * related videos, side menu) and refuse to play them if one still gets opened.
 *
 * Works on the JSON responses of the YouTube TV (leanback) client, so it does
 * not depend on DOM class names.
 */

const origParse = JSON.parse;
JSON.parse = function () {
  const r = origParse.apply(this, arguments);
  if (!configRead('removeShorts')) return r;

  try {
    const removed = removeShortsFromResponse(r);
    if (removed > 0) {
      console.info('[shorts] removed', removed, 'Shorts item(s)');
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
