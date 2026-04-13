const state = {
  meta: null,
  assetCatalog: null,
  assetCatalogError: null,
  tasks: [],
  selectedTaskId: null,
  selectedTask: null,
  selectedPlanId: null,
  runs: [],
  selectedJobId: null,
  selectedRun: null,
  activeTask: null,
  activePlan: null,
  activeRun: null,
  currentView: "board",
  selectedOfficeId: "dispatcher",
  openTaskPanelId: "idle",
  selectedRecruitCandidateId: null,
  appointedChiefId: null,
  appointedOfficeCharacterIds: {},
  activeArtifactId: null,
  activeMarketKind: null,
  activeMarketId: null,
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
