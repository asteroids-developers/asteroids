// Events survive render frames without a fixed simulation step.
export function createActionLatch() {
  let pending = [];
  return {
    push(action) { pending.push(action); },
    take() { const actions = pending; pending = []; return actions; },
    clear() { pending = []; },
  };
}
