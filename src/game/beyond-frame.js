// Page rescue uses simulation seconds and explicit actions only.
export const BEYOND_MODE = 'beyond-frame';
export const RESCUE_ACTIONS = ['signal', 'power', 'coordinates', 'airlock'];
export function createRescue() {
  return { phase: 'depart', travel: 0, beacons: 0 };
}
export function advanceRescue(state, actions, dt) {
  const rescue = state.rescue;
  if (rescue.phase === 'depart' || rescue.phase === 'return') {
    rescue.travel = Math.min(1, rescue.travel + dt / 0.8);
    if (rescue.travel >= 1) {
      if (rescue.phase === 'return') { rescue.phase = 'home'; state.status = 'won'; state.score = 300; }
      else rescue.phase = 'beacons';
    }
    return;
  }
  // At most one action per step: early/future clicks cannot skip stages.
  if (rescue.phase === 'beacons' && actions?.[0] === RESCUE_ACTIONS[rescue.beacons]) {
    rescue.beacons++;
    if (rescue.beacons === 4) { rescue.phase = 'return'; rescue.travel = 0; }
  }
}
