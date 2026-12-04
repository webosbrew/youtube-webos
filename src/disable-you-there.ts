/**
 * Disables YouTube's "Continue watching?" auto-pause prompt.
 *
 * 1. While a video is playing, the last-activity timestamp (`window._lact`)
 *    is kept fresh. The TV client defines it in its base bundle and sends
 *    the idle time as `playbackContext.lactMilliseconds` with every player
 *    request, so the server doesn't add the prompt in the first place.
 * 2. If the prompt still arrives, it is read from
 *    `messages[].youThereRenderer` of the player response, so it is pruned
 *    from every parsed JSON response. Only the top level (`/player`) and
 *    `playerResponse` (watch/next) are checked. If the prompt shows up
 *    again, look for other nestings first, e.g. batched responses.
 */

import { configRead } from './config';

type JSONReviver = Parameters<typeof JSON.parse>[1];

function pruneYouThere(obj: unknown) {
  if (obj === null || typeof obj !== 'object') return;
  const messages = (obj as { messages?: unknown }).messages;
  if (!Array.isArray(messages)) return;

  const filtered = messages.filter(
    (m) => !(m !== null && typeof m === 'object' && 'youThereRenderer' in m)
  );
  if (filtered.length !== messages.length) {
    (obj as { messages: unknown[] }).messages = filtered;
    console.info('[you-there] Removed youThereRenderer');
  }
}

const originalParse = JSON.parse;

function jsonParse(str: string, reviver?: JSONReviver) {
  const res = originalParse(str, reviver) as unknown;

  if (!configRead('disableYouThere')) return res;

  pruneYouThere(res);
  if (res !== null && typeof res === 'object') {
    // Player response can also be nested inside a "next"/watch response.
    pruneYouThere((res as { playerResponse?: unknown }).playerResponse);
  }

  return res;
}

JSON.parse = jsonParse;

const w = window as unknown as { _lact?: number };
let lactMissingLogged = false;

setInterval(() => {
  if (!configRead('disableYouThere')) return;

  const video = document.querySelector('video');
  if (!video || video.paused || video.ended) return;

  if (typeof w._lact === 'number') {
    w._lact = Date.now();
  } else if (!lactMissingLogged) {
    lactMissingLogged = true;
    console.debug('[you-there] window._lact is missing, relying on pruning');
  }
}, 60_000);
