const STORAGE_PREFIX = 'asteroids:best-score:v1:';
const isScore = value => Number.isSafeInteger(value) && value >= 0;

// Storage is resolved lazily: browsers may deny access to localStorage itself.
export function createHighScores(getStorage = () => globalThis.localStorage) {
  const scores = new Map();

  function get(missionId) {
    let best = scores.get(missionId) ?? 0;
    try {
      const saved = JSON.parse(getStorage().getItem(STORAGE_PREFIX + missionId));
      if (isScore(saved)) best = Math.max(best, saved);
    } catch {
      // Missing, corrupt or unavailable storage must not interrupt a flight.
    }
    scores.set(missionId, best);
    return best;
  }

  function record(missionId, score) {
    const best = get(missionId);
    if (!isScore(score) || score <= best) return best;
    scores.set(missionId, score);
    try {
      getStorage().setItem(STORAGE_PREFIX + missionId, JSON.stringify(score));
    } catch {
      // Keep the record for this page session when persistence is unavailable.
    }
    return score;
  }

  return { get, record };
}
