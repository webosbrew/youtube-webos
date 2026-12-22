import { configRead } from './config';
import { getPlayerManager, PlayerMode } from './player_api';
import type { EventMapOf, PlayerManager, VideoID } from './player_api';
import { showNotification } from './ui';

const playerManager = await getPlayerManager();

function shouldForce() {
  return configRead('forceHighResVideo');
}

type EventMap = EventMapOf<PlayerManager>;

function getMaxQualityLabel(player: PlayerManager['player']) {
  return player.getAvailableQualityData()[0]?.qualityLabel;
}

function notifyPlaybackQuality(this: PlayerManager) {
  if (!shouldForce()) return;

  const player = this.player;

  const selected = player.getPlaybackQualityLabel();
  const max = getMaxQualityLabel(player);

  showNotification(`${selected} selected (Max ${max})`, 3000);

  this.removeEventListener('playbackStart', notifyPlaybackQuality);
}

/**
 * Applying a quality range makes YouTube reload the `<video>` element, even
 * when the quality doesn't change. That reload costs seconds of startup time.
 *
 * So if the video already started at its max quality, don't touch the range.
 * Instead, keep an eye on it and only force the range if adaptive streaming
 * later drops below max.
 */
function watchForDowngrade(manager: PlayerManager) {
  const player = manager.player;
  const videoID = player.getVideoData().video_id;

  const intervalToken = window.setInterval(() => {
    if (player.getVideoData().video_id !== videoID) {
      clearInterval(intervalToken);
      return;
    }

    const curr = player.getPlaybackQualityLabel();
    const max = getMaxQualityLabel(player);
    if (!curr || !max || curr === max) return;

    clearInterval(intervalToken);
    console.info(
      `[video-quality] quality dropped to ${curr} (max ${max}), forcing range`
    );
    player.setPlaybackQualityRange('highres', 'highres');
  }, 2000);
}

function setPlaybackQuality(this: PlayerManager, _: unknown) {
  if (this.playerMode === PlayerMode.PREVIEW) return;

  console.debug('[video-quality] setting playback quality');
  this.removeEventListener('playbackStart', setPlaybackQuality);

  const prevQuality = this.player.getPlaybackQualityLabel();

  if (prevQuality && prevQuality === getMaxQualityLabel(this.player)) {
    console.debug('[video-quality] already at max quality, skipping reload');
    notifyPlaybackQuality.call(this);
    watchForDowngrade(this);
    return;
  }

  this.player.setPlaybackQualityRange('highres', 'highres');

  let timeoutToken: number | undefined;

  // No reliable event for quality change, so poll for it
  const intervalToken = window.setInterval(() => {
    const currQuality = this.player.getPlaybackQualityLabel();
    if (currQuality !== prevQuality) {
      notifyPlaybackQuality.call(this);
      clearInterval(intervalToken);
      clearTimeout(timeoutToken);
    }
  }, 100);

  timeoutToken = window.setTimeout(() => {
    console.warn('[video-quality] timed out waiting for quality change');
    clearInterval(intervalToken);
    notifyPlaybackQuality.call(this);
  }, 3000);
}

function handleNewVideo(this: PlayerManager, _: EventMap['newVideo']) {
  if (!shouldForce()) return;

  this.removeEventListener('playbackStart', setPlaybackQuality);
  this.addEventListener('playbackStart', setPlaybackQuality);
}

playerManager.addEventListener('newVideo', handleNewVideo);
