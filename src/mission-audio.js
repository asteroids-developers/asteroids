// Keep the existing OIIA soundtrack in regular missions; rave owns its own clock.
export function createMissionAudio(track, rave) {
  return {
    start(isRave, oiiaEnabled = true) {
      if (isRave) {
        track.pause();
        rave.start();
      } else {
        rave.setPlaying(false);
        if (!oiiaEnabled) track.pause();
        else if (track.paused) track.play().catch(error => console.warn('Не удалось запустить трек OIIA.', error));
      }
    },
    setPlaying(isRave, playing) {
      if (!isRave) return;
      track.pause();
      rave.setPlaying(playing);
    },
    select(isRave) {
      rave.setPlaying(false);
      if (isRave) track.pause();
    },
  };
}
