// Browser persistence stays outside the deterministic simulation.
export function createRecords(getStorage = () => window.localStorage) {
  const session = new Map();
  const key = id => 'asteroids:best-score:v1:' + id;

  function best(id) {
    let saved = 0;
    try {
      const value = JSON.parse(getStorage().getItem(key(id)));
      if (Number.isSafeInteger(value) && value >= 0) saved = value;
    } catch {
      // Storage may be disabled or contain invalid data.
    }
    return Math.max(saved, session.get(id) ?? 0);
  }

  function record(id, score) {
    const previous = best(id);
    if (!Number.isSafeInteger(score) || score <= previous) return false;
    session.set(id, score);
    try {
      getStorage().setItem(key(id), JSON.stringify(score));
    } catch {
      // Keep the record for this session if persistence is unavailable.
    }
    return true;
  }

  return { best, record };
}
