const state = {
  meta: null,
  runs: [],
  selectedJobId: null,
  selectedRun: null,
  currentView: "board",
  selectedOfficeId: "dispatcher",
  openTaskPanelId: "recruit",
  activeArtifactId: null,
  isSubmitting: false,
  error: null,
  lastRefreshedAt: null,
};

const listeners = new Set();

export function getState() {
  return state;
}

export function updateState(patch) {
  Object.assign(state, patch);
  listeners.forEach((listener) => listener(state));
}

export function subscribe(listener) {
  listeners.add(listener);
  listener(state);
  return () => listeners.delete(listener);
}
